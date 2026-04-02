import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { rateLimit } from "@/lib/rateLimit";
import { COMPANY_ID, COMPANY_NAME } from "@/lib/constants";

export async function POST(req: NextRequest) {
    // Rate limit: 10 emails per minute per IP
    const rateLimitResponse = rateLimit(req, { max: 10, windowMs: 60_000, keyPrefix: "send-email" });
    if (rateLimitResponse) return rateLimitResponse;

    if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
        console.error("[send-email] Missing GMAIL_USER or GMAIL_APP_PASSWORD env vars");
        return NextResponse.json(
            { success: false, error: "Email service not configured" },
            { status: 503 }
        );
    }

    const {
        type,
        name, email, phone,
        projectType, totalAmount,
        plan, carpetArea,
        // tenantId, tenantEmail, tenantBusinessName come from constants
        // lead_won fields
        leadName, clientEmail, estimatedValue,
        // project_assigned fields
        memberEmail, memberName, role, projectName,
        // consultation fields
        customerName, customerEmail, customerPhone, requirement,
    } = await req.json();

    const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: process.env.GMAIL_USER,
            pass: process.env.GMAIL_APP_PASSWORD,
        },
    });

    const businessName = COMPANY_NAME;
    const tenantEmail = process.env.OWNER_EMAIL || process.env.GMAIL_USER || "";

    try {
        // ── Welcome email (sent right after signup, no estimate data needed) ──
        if (type === "welcome") {
            await transporter.sendMail({
                from: `"${businessName}" <${process.env.GMAIL_USER}>`,
                to: email,
                subject: `Welcome to ${businessName}! 🎉`,
                html: `
                    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 32px;">
                        <div style="background: linear-gradient(135deg, #0F172A, #1E293B);
                                    border-radius: 16px; padding: 32px; margin-bottom: 28px; text-align: center;">
                            <h1 style="color: #ffffff; margin: 0; font-size: 28px;">Welcome, ${name}!</h1>
                            <p style="color: #94A3B8; margin: 12px 0 0; font-size: 15px;">
                                Your account has been created successfully.
                            </p>
                        </div>
                        <p style="color: #475569; font-size: 16px; line-height: 1.6;">
                            We're thrilled to have you on board at <strong>${businessName}</strong>.
                            You're just moments away from seeing your personalised interior design estimate.
                        </p>
                        <div style="background: #F8FAFC; border-radius: 12px; padding: 20px; margin: 24px 0;">
                            <p style="margin: 0 0 8px; color: #64748B; font-size: 14px; font-weight: 600;
                                       text-transform: uppercase; letter-spacing: 0.05em;">What happens next?</p>
                            <ul style="margin: 0; padding-left: 20px; color: #475569; font-size: 15px; line-height: 1.8;">
                                <li>Review your detailed cost breakdown</li>
                                <li>Our design team will reach out to discuss your project</li>
                                <li>Get a site visit booked at your convenience</li>
                            </ul>
                        </div>
                        <p style="color: #94A3B8; font-size: 13px; margin-top: 32px;">
                            You can always log back in to view your estimates and project updates from your dashboard.
                        </p>
                    </div>
                `,
            });
            return NextResponse.json({ success: true });
        }

        // ── Lead won: notify owner + client ──
        if (type === "lead_won") {
            const formattedValue = estimatedValue
                ? `₹ ${Number(estimatedValue).toLocaleString("en-IN")}`
                : "—";

            if (tenantEmail) {
                await transporter.sendMail({
                    from: `"${businessName} - Leads" <${process.env.GMAIL_USER}>`,
                    to: tenantEmail,
                    subject: `Lead Converted: "${leadName || name}" is now a Project`,
                    html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px;">
                      <div style="background:linear-gradient(135deg,#0F172A,#1E293B);border-radius:12px;padding:24px;margin-bottom:24px;">
                        <h2 style="color:#fff;margin:0;">Lead Won!</h2>
                        <p style="color:#94A3B8;margin:8px 0 0;font-size:14px;">A lead has been converted to an active project.</p>
                      </div>
                      <table style="width:100%;border-collapse:collapse;">
                        <tr>
                          <td style="padding:10px 0;color:#64748B;font-size:14px;width:140px;border-bottom:1px solid #F1F5F9;">Client</td>
                          <td style="padding:10px 0;color:#0F172A;font-weight:600;border-bottom:1px solid #F1F5F9;">${leadName || name || "—"}</td>
                        </tr>
                        <tr>
                          <td style="padding:10px 0;color:#64748B;font-size:14px;border-bottom:1px solid #F1F5F9;">Email</td>
                          <td style="padding:10px 0;color:#0F172A;font-weight:600;border-bottom:1px solid #F1F5F9;">${clientEmail || email || "—"}</td>
                        </tr>
                        <tr>
                          <td style="padding:10px 0;color:#64748B;font-size:14px;border-bottom:1px solid #F1F5F9;">Phone</td>
                          <td style="padding:10px 0;color:#0F172A;font-weight:600;border-bottom:1px solid #F1F5F9;">${phone || "—"}</td>
                        </tr>
                        <tr>
                          <td style="padding:10px 0;color:#64748B;font-size:14px;">Contract Value</td>
                          <td style="padding:10px 0;color:#0F172A;font-weight:700;font-size:18px;">${formattedValue}</td>
                        </tr>
                      </table>
                      <p style="color:#475569;font-size:14px;margin-top:24px;">Log in to your Projects dashboard to manage this project.</p>
                    </div>`,
                });
            }

            const recipientEmail = clientEmail || email;
            if (recipientEmail) {
                await transporter.sendMail({
                    from: `"${businessName}" <${process.env.GMAIL_USER}>`,
                    to: recipientEmail,
                    subject: `Your project with ${businessName} is now underway!`,
                    html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px;">
                      <div style="background:linear-gradient(135deg,#0F172A,#1E293B);border-radius:12px;padding:24px;margin-bottom:24px;">
                        <h2 style="color:#fff;margin:0;">Your Project Has Started!</h2>
                        <p style="color:#94A3B8;margin:8px 0 0;font-size:14px;">${businessName}</p>
                      </div>
                      <p style="color:#475569;font-size:16px;">Hi ${leadName || name},</p>
                      <p style="color:#475569;font-size:16px;">
                        We're thrilled to confirm that your interior design project with
                        <strong>${businessName}</strong> is officially underway.
                        Our team will be in touch shortly to arrange a site visit and discuss timelines.
                      </p>
                    </div>`,
                });
            }

            return NextResponse.json({ success: true });
        }

        // ── Project assigned: notify employee ──
        if (type === "project_assigned") {
            if (!memberEmail) {
                return NextResponse.json({ success: false, error: "Missing memberEmail" }, { status: 400 });
            }
            const displayRole = role
                ? role.charAt(0).toUpperCase() + role.slice(1)
                : "Team Member";

            await transporter.sendMail({
                from: `"${businessName}" <${process.env.GMAIL_USER}>`,
                to: memberEmail,
                subject: `You've been assigned as ${displayRole} on "${projectName || "a project"}"`,
                html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px;">
                  <div style="background:linear-gradient(135deg,#0F172A,#1E293B);border-radius:12px;padding:24px;margin-bottom:24px;">
                    <h2 style="color:#fff;margin:0;">Project Assignment</h2>
                    <p style="color:#94A3B8;margin:8px 0 0;font-size:14px;">${businessName}</p>
                  </div>
                  <p style="color:#475569;font-size:16px;">Hi ${memberName || "there"},</p>
                  <p style="color:#475569;font-size:16px;">
                    You have been assigned as <strong>${displayRole}</strong> on the project
                    <strong>"${projectName || "a new project"}"</strong>.
                  </p>
                  <div style="background:#F8FAFC;border-radius:12px;padding:20px;margin:24px 0;">
                    <p style="margin:0;color:#64748B;font-size:14px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;">Your Role</p>
                    <p style="margin:8px 0 0;color:#0F172A;font-size:22px;font-weight:700;">${displayRole}</p>
                  </div>
                  <p style="color:#475569;font-size:16px;">Log in to your employee dashboard to view project details and your tasks.</p>
                </div>`,
            });

            return NextResponse.json({ success: true });
        }

        // ── Consultation form submission notification ──
        if (type === "consultation") {
            const cName = customerName || name || "Customer";
            const cEmail = customerEmail || email || "";
            const cPhone = customerPhone || phone || "";
            const cReq = requirement || "";

            // Notify business owner
            if (tenantEmail) {
                await transporter.sendMail({
                    from: `"${businessName} - Inquiries" <${process.env.GMAIL_USER}>`,
                    to: tenantEmail,
                    subject: `New Consultation Request: ${cName}`,
                    html: `
                        <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px;">
                            <div style="background:linear-gradient(135deg,#0F172A,#1E293B);border-radius:12px;padding:24px;margin-bottom:24px;">
                                <h2 style="color:#fff;margin:0;">New Consultation Request</h2>
                                <p style="color:#94A3B8;margin:8px 0 0;font-size:14px;">A visitor just submitted a contact form on your website.</p>
                            </div>
                            <table style="width:100%;border-collapse:collapse;">
                                <tr><td style="padding:12px 0;color:#64748B;font-size:14px;width:140px;border-bottom:1px solid #F1F5F9;">Name</td><td style="padding:12px 0;color:#0F172A;font-weight:600;border-bottom:1px solid #F1F5F9;">${cName}</td></tr>
                                <tr><td style="padding:12px 0;color:#64748B;font-size:14px;border-bottom:1px solid #F1F5F9;">Phone</td><td style="padding:12px 0;color:#0F172A;font-weight:600;border-bottom:1px solid #F1F5F9;">${cPhone || "—"}</td></tr>
                                <tr><td style="padding:12px 0;color:#64748B;font-size:14px;border-bottom:1px solid #F1F5F9;">Email</td><td style="padding:12px 0;color:#0F172A;font-weight:600;border-bottom:1px solid #F1F5F9;">${cEmail || "—"}</td></tr>
                                <tr><td style="padding:12px 0;color:#64748B;font-size:14px;">Message</td><td style="padding:12px 0;color:#0F172A;font-weight:600;">${cReq || "—"}</td></tr>
                            </table>
                        </div>
                    `,
                });
            }

            // Confirmation to the customer (if email provided)
            if (cEmail) {
                await transporter.sendMail({
                    from: `"${businessName}" <${process.env.GMAIL_USER}>`,
                    to: cEmail,
                    subject: `We've received your request, ${cName}!`,
                    html: `
                        <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px;">
                            <div style="background:linear-gradient(135deg,#0F172A,#1E293B);border-radius:12px;padding:24px;margin-bottom:24px;text-align:center;">
                                <h2 style="color:#fff;margin:0;">Thank You, ${cName}!</h2>
                                <p style="color:#94A3B8;margin:8px 0 0;font-size:14px;">Your consultation request has been received.</p>
                            </div>
                            <p style="color:#475569;font-size:16px;line-height:1.6;">
                                Our team will review your requirements and get back to you within <strong>24 hours</strong>.
                            </p>
                            <p style="color:#475569;font-size:14px;line-height:1.6;margin-top:24px;border-top:1px solid #F1F5F9;padding-top:16px;">
                                — The ${businessName} Team
                            </p>
                        </div>
                    `,
                });
            }

            return NextResponse.json({ success: true });
        }

        // ── Estimate confirmation + lead notification (default flow) ──
        if (!email || !name) {
            return NextResponse.json({ success: false, error: "Missing required fields" }, { status: 400 });
        }
        const formattedAmount = `₹ ${Number(totalAmount).toLocaleString("en-IN")}`;

        // 1. Estimate ready email → customer
        const planLabel = plan ? String(plan) : "";
        const areaLabel = carpetArea ? `${carpetArea} sq ft` : "";
        const subheadParts = [projectType, planLabel ? `${planLabel} Plan` : "", areaLabel].filter(Boolean);
        await transporter.sendMail({
            from: `"${businessName}" <${process.env.GMAIL_USER}>`,
            to: email,
            subject: `Your Interior Design Estimate is Ready — ${formattedAmount}`,
            html: `
                <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px;">

                  <!-- Dark header banner -->
                  <div style="background:linear-gradient(135deg,#0F172A,#1E293B);
                              border-radius:16px;padding:36px 32px;margin-bottom:28px;text-align:center;">
                    <p style="color:#94A3B8;margin:0 0 6px;font-size:12px;
                               letter-spacing:0.1em;text-transform:uppercase;">${businessName}</p>
                    <h1 style="color:#fff;margin:0;font-size:26px;font-weight:700;">
                      Your Estimate is Ready, ${name}!
                    </h1>
                    <p style="color:#94A3B8;margin:12px 0 0;font-size:14px;">
                      Here's a summary of your personalised interior design estimate.
                    </p>
                  </div>

                  <!-- Big amount card -->
                  <div style="background:#F8FAFC;border-radius:12px;padding:24px;
                              margin-bottom:24px;text-align:center;border:1px solid #E2E8F0;">
                    <p style="margin:0;color:#64748B;font-size:12px;
                               text-transform:uppercase;letter-spacing:0.08em;">Estimated Cost</p>
                    <p style="margin:8px 0 0;color:#0F172A;font-size:40px;
                               font-weight:800;letter-spacing:-1px;">${formattedAmount}</p>
                    ${subheadParts.length ? `<p style="margin:6px 0 0;color:#94A3B8;font-size:13px;">${subheadParts.join(" · ")}</p>` : ""}
                  </div>

                  <!-- What happens next -->
                  <div style="margin-bottom:28px;">
                    <p style="color:#0F172A;font-weight:700;font-size:15px;margin:0 0 12px;">
                      What happens next?
                    </p>
                    <table style="width:100%;border-collapse:collapse;">
                      <tr>
                        <td style="padding:10px 0;vertical-align:top;width:32px;">
                          <span style="display:inline-block;width:24px;height:24px;background:#0F172A;
                                       border-radius:50%;color:#fff;font-size:12px;font-weight:700;
                                       text-align:center;line-height:24px;">1</span>
                        </td>
                        <td style="padding:10px 0 10px 12px;color:#475569;font-size:14px;
                                   border-bottom:1px solid #F1F5F9;">
                          Our design team reviews your requirements (usually within 24 hours)
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:10px 0;vertical-align:top;width:32px;">
                          <span style="display:inline-block;width:24px;height:24px;background:#0F172A;
                                       border-radius:50%;color:#fff;font-size:12px;font-weight:700;
                                       text-align:center;line-height:24px;">2</span>
                        </td>
                        <td style="padding:10px 0 10px 12px;color:#475569;font-size:14px;
                                   border-bottom:1px solid #F1F5F9;">
                          We call you to discuss your vision, timeline, and any customisations
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:10px 0;vertical-align:top;width:32px;">
                          <span style="display:inline-block;width:24px;height:24px;background:#0F172A;
                                       border-radius:50%;color:#fff;font-size:12px;font-weight:700;
                                       text-align:center;line-height:24px;">3</span>
                        </td>
                        <td style="padding:10px 0 10px 12px;color:#475569;font-size:14px;">
                          A free site visit is scheduled at your convenience to finalise the estimate
                        </td>
                      </tr>
                    </table>
                  </div>

                  <!-- CTA button -->
                  <div style="text-align:center;margin-bottom:28px;">
                    <a href="${process.env.NEXT_PUBLIC_SITE_URL || "https://uhddesign.in"}/book-consultation"
                       style="display:inline-block;background:#0F172A;color:#fff;
                              font-size:15px;font-weight:600;padding:14px 32px;
                              border-radius:10px;text-decoration:none;">
                      Book a Free Consultation →
                    </a>
                  </div>

                  <!-- Disclaimer + footer -->
                  <p style="color:#94A3B8;font-size:12px;line-height:1.6;
                             border-top:1px solid #F1F5F9;padding-top:20px;margin-top:8px;">
                    This estimate is indicative and based on standard specifications.
                    Final costs are confirmed after site measurement and design finalisation.
                    You can reply to this email or call us directly to speak with a designer.
                  </p>

                </div>
            `,
        });

        // 2. Lead notification → tenant owner (business admin)
        if (tenantEmail) {
            await transporter.sendMail({
                from: `"${businessName} - Leads" <${process.env.GMAIL_USER}>`,
                to: tenantEmail,
                subject: `New Lead: ${name} — ${formattedAmount}`,
                html: `
                    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 32px;">
                        <div style="background: linear-gradient(135deg, #0F172A, #1E293B);
                                    border-radius: 12px; padding: 24px; margin-bottom: 24px;">
                            <h2 style="color: #ffffff; margin: 0;">New Lead Received!</h2>
                            <p style="color: #94A3B8; margin: 8px 0 0; font-size: 14px;">
                                A potential client just submitted an estimate on your website.
                            </p>
                        </div>
                        <table style="width: 100%; border-collapse: collapse;">
                            <tr>
                                <td style="padding: 12px 0; color: #64748B; font-size: 14px; width: 140px;
                                           border-bottom: 1px solid #F1F5F9;">Name</td>
                                <td style="padding: 12px 0; color: #0F172A; font-weight: 600;
                                           border-bottom: 1px solid #F1F5F9;">${name}</td>
                            </tr>
                            <tr>
                                <td style="padding: 12px 0; color: #64748B; font-size: 14px;
                                           border-bottom: 1px solid #F1F5F9;">Phone</td>
                                <td style="padding: 12px 0; color: #0F172A; font-weight: 600;
                                           border-bottom: 1px solid #F1F5F9;">${phone ? (phone.startsWith('+') ? phone : '+91 ' + phone) : '—'}</td>
                            </tr>
                            <tr>
                                <td style="padding: 12px 0; color: #64748B; font-size: 14px;
                                           border-bottom: 1px solid #F1F5F9;">Email</td>
                                <td style="padding: 12px 0; color: #0F172A; font-weight: 600;
                                           border-bottom: 1px solid #F1F5F9;">${email}</td>
                            </tr>
                            <tr>
                                <td style="padding: 12px 0; color: #64748B; font-size: 14px;
                                           border-bottom: 1px solid #F1F5F9;">Project Type</td>
                                <td style="padding: 12px 0; color: #0F172A; font-weight: 600;
                                           border-bottom: 1px solid #F1F5F9;">${projectType}</td>
                            </tr>
                            <tr>
                                <td style="padding: 12px 0; color: #64748B; font-size: 14px;">Estimate</td>
                                <td style="padding: 12px 0; color: #0F172A; font-weight: 700;
                                           font-size: 18px;">${formattedAmount}</td>
                            </tr>
                        </table>
                        <p style="color: #475569; font-size: 14px; margin-top: 24px;">
                            Log in to your dashboard to view the full estimate details and follow up with this lead.
                        </p>
                    </div>
                `,
            });
        }

        return NextResponse.json({ success: true });
    } catch (err) {
        console.error("Email send error:", err);
        return NextResponse.json({ success: false, error: "Email failed" }, { status: 500 });
    }
}
