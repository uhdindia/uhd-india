import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { verifyAuth, verifyCronSecret, verifyTenantAccess } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rateLimit";

interface InvoiceRow {
  id: string;
  invoice_number: string;
  client_name: string;
  client_id: string;
  amount: number;
  paid_amount: number;
  due_date: string;
  status: string;
  project_id: string;
  last_reminder_sent_at?: string | null;
}

interface VendorBillRow {
  id: string;
  vendor_name: string;
  amount: number;
  paid_amount: number;
  due_date: string;
  status: string;
  project_id: string;
  last_reminder_sent_at?: string | null;
}

function formatAmount(amount: number): string {
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  return `₹${amount.toLocaleString("en-IN")}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" });
}

export async function POST(req: NextRequest) {
  try {
    const rateLimited = rateLimit(req, { max: 3, windowMs: 60_000, keyPrefix: "payment-rem" });
    if (rateLimited) return rateLimited;

    const isCron = verifyCronSecret(req);
    let verifiedUserId: string | null = null;

    if (!isCron) {
      const { user: authUser, response: authError } = await verifyAuth(req);
      if (authError) return authError;
      verifiedUserId = authUser!.id;
    }

    const { tenantId, targetType, targetId } = await req.json();
    if (!tenantId) {
      return NextResponse.json({ success: false, error: "Missing tenantId" }, { status: 400 });
    }

    if (!isCron && verifiedUserId) {
      const hasAccess = await verifyTenantAccess(verifiedUserId, tenantId);
      if (!hasAccess) {
        return NextResponse.json({ error: "Forbidden: not a member of this tenant" }, { status: 403 });
      }
    }

    const supabase = getSupabaseAdmin();

    const { data: tenantData } = await supabase.from("tenants").select("email,name").eq("id", tenantId).single();
    const businessName = tenantData?.name || "Interior Studio";
    const tenantOwnerEmail = tenantData?.email || process.env.GMAIL_USER;

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
    });

    const now = new Date();
    const threeDaysFromNow = new Date(now.getTime() + 3 * 86400000);
    const deduplicationWindowMs = 24 * 60 * 60 * 1000;
    let sentCount = 0;

    // ── MANUAL SINGLE REMINDER ──────────────────────────────────────────────
    if (targetType && targetId) {
      if (targetType === "invoice") {
        const { data: inv } = await supabase
          .from("invoices")
          .select("*")
          .eq("id", targetId)
          .eq("tenant_id", tenantId)
          .single();

        if (!inv) return NextResponse.json({ success: false, error: "Invoice not found" }, { status: 404 });

        const outstanding = inv.amount - (inv.paid_amount || 0);
        if (outstanding <= 0) return NextResponse.json({ success: true, sent: 0, message: "Invoice already paid" });

        if (inv.last_reminder_sent_at) {
          const lastMs = new Date(inv.last_reminder_sent_at).getTime();
          if (now.getTime() - lastMs < deduplicationWindowMs) {
            return NextResponse.json({ success: true, sent: 0, message: "Reminder already sent within last 24 hours" });
          }
        }

        await transporter.sendMail({
          from: `"${businessName} - Finance" <${process.env.GMAIL_USER}>`,
          to: tenantOwnerEmail,
          subject: `Payment Reminder: ${inv.invoice_number} — ${formatAmount(outstanding)} outstanding`,
          html: buildSingleInvoiceEmail(inv, outstanding, businessName),
        });

        await supabase.from("invoices").update({ last_reminder_sent_at: now.toISOString() }).eq("id", targetId);
        sentCount = 1;
      } else if (targetType === "bill") {
        const { data: bill } = await supabase
          .from("vendor_bills")
          .select("*")
          .eq("id", targetId)
          .eq("tenant_id", tenantId)
          .single();

        if (!bill) return NextResponse.json({ success: false, error: "Vendor bill not found" }, { status: 404 });

        const outstanding = bill.amount - (bill.paid_amount || 0);
        if (outstanding <= 0) return NextResponse.json({ success: true, sent: 0, message: "Bill already paid" });

        if (bill.last_reminder_sent_at) {
          const lastMs = new Date(bill.last_reminder_sent_at).getTime();
          if (now.getTime() - lastMs < deduplicationWindowMs) {
            return NextResponse.json({ success: true, sent: 0, message: "Reminder already sent within last 24 hours" });
          }
        }

        await transporter.sendMail({
          from: `"${businessName} - Finance" <${process.env.GMAIL_USER}>`,
          to: tenantOwnerEmail,
          subject: `Vendor Payment Due: ${bill.vendor_name} — ${formatAmount(outstanding)}`,
          html: buildSingleBillEmail(bill, outstanding, businessName),
        });

        await supabase.from("vendor_bills").update({ last_reminder_sent_at: now.toISOString() }).eq("id", targetId);
        sentCount = 1;
      }
      return NextResponse.json({ success: true, sent: sentCount });
    }

    // ── BULK REMINDERS ──────────────────────────────────────────────────────
    const { data: allInvoices } = await supabase
      .from("invoices")
      .select("id,invoice_number,client_name,client_id,amount,paid_amount,due_date,status,project_id,last_reminder_sent_at")
      .eq("tenant_id", tenantId)
      .in("status", ["sent", "partial", "overdue"]);

    const overdueInvoices: InvoiceRow[] = [];
    const upcomingInvoices: InvoiceRow[] = [];

    for (const row of (allInvoices || []) as InvoiceRow[]) {
      if (row.last_reminder_sent_at) {
        const lastMs = new Date(row.last_reminder_sent_at).getTime();
        if (now.getTime() - lastMs < deduplicationWindowMs) continue;
      }
      if ((row.paid_amount || 0) >= row.amount) continue;
      const dueDateMs = new Date(row.due_date).getTime();
      if (dueDateMs > 0 && dueDateMs < now.getTime()) overdueInvoices.push(row);
      else if (dueDateMs > 0 && dueDateMs <= threeDaysFromNow.getTime()) upcomingInvoices.push(row);
    }

    const { data: allBills } = await supabase
      .from("vendor_bills")
      .select("id,vendor_name,amount,paid_amount,due_date,status,project_id,last_reminder_sent_at")
      .eq("tenant_id", tenantId)
      .in("status", ["pending", "partial", "overdue"]);

    const overdueBills: VendorBillRow[] = [];
    const upcomingBills: VendorBillRow[] = [];

    for (const row of (allBills || []) as VendorBillRow[]) {
      if (row.last_reminder_sent_at) {
        const lastMs = new Date(row.last_reminder_sent_at).getTime();
        if (now.getTime() - lastMs < deduplicationWindowMs) continue;
      }
      if ((row.paid_amount || 0) >= row.amount) continue;
      const dueDateMs = new Date(row.due_date).getTime();
      if (dueDateMs > 0 && dueDateMs < now.getTime()) overdueBills.push(row);
      else if (dueDateMs > 0 && dueDateMs <= threeDaysFromNow.getTime()) upcomingBills.push(row);
    }

    const totalItems = overdueInvoices.length + upcomingInvoices.length + overdueBills.length + upcomingBills.length;
    if (totalItems === 0) {
      return NextResponse.json({ success: true, sent: 0, message: "No overdue or upcoming items" });
    }

    await transporter.sendMail({
      from: `"${businessName} - Finance" <${process.env.GMAIL_USER}>`,
      to: tenantOwnerEmail,
      subject: `Payment Digest: ${totalItems} item${totalItems > 1 ? "s" : ""} need attention`,
      html: `<div style="font-family:sans-serif;max-width:640px;margin:0 auto;padding:32px;">
        <div style="background:linear-gradient(135deg,#0f172a,#1e293b);border-radius:12px;padding:24px;margin-bottom:24px;">
          <h2 style="color:#fff;margin:0;">Payment Reminders</h2>
          <p style="color:#94a3b8;margin:8px 0 0;font-size:14px;">${totalItems} financial item${totalItems > 1 ? "s" : ""} need your attention.</p>
        </div>
        ${buildInvoiceTable(overdueInvoices, "#dc2626", "Overdue Invoices")}
        ${buildInvoiceTable(upcomingInvoices, "#d97706", "Upcoming Due Invoices (next 3 days)")}
        ${buildBillTable(overdueBills, "#dc2626", "Overdue Vendor Bills")}
        ${buildBillTable(upcomingBills, "#d97706", "Upcoming Vendor Bills (next 3 days)")}
        <p style="color:#64748b;font-size:13px;margin-top:24px;">Log in to your Finance dashboard to record payments and manage these items.</p>
      </div>`,
    });
    sentCount = 1;

    const ts = now.toISOString();
    const invIds = [...overdueInvoices, ...upcomingInvoices].map((i) => i.id);
    const billIds = [...overdueBills, ...upcomingBills].map((b) => b.id);
    if (invIds.length) await supabase.from("invoices").update({ last_reminder_sent_at: ts }).in("id", invIds);
    if (billIds.length) await supabase.from("vendor_bills").update({ last_reminder_sent_at: ts }).in("id", billIds);

    return NextResponse.json({
      success: true, sent: sentCount,
      overdueInvoices: overdueInvoices.length, upcomingInvoices: upcomingInvoices.length,
      overdueBills: overdueBills.length, upcomingBills: upcomingBills.length,
    });
  } catch (error) {
    console.error("Payment reminder error:", error);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}

function buildSingleInvoiceEmail(inv: InvoiceRow, outstanding: number, businessName: string): string {
  return `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px;">
    <div style="background:linear-gradient(135deg,#0f172a,#1e293b);border-radius:12px;padding:24px;margin-bottom:24px;">
      <h2 style="color:#fff;margin:0;">Invoice Payment Reminder</h2>
      <p style="color:#94a3b8;margin:8px 0 0;font-size:14px;">${businessName}</p>
    </div>
    <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
      <tr><td style="padding:10px 0;color:#64748b;font-size:14px;border-bottom:1px solid #f1f5f9;">Invoice #</td><td style="padding:10px 0;color:#0f172a;font-weight:600;border-bottom:1px solid #f1f5f9;">${inv.invoice_number}</td></tr>
      <tr><td style="padding:10px 0;color:#64748b;font-size:14px;border-bottom:1px solid #f1f5f9;">Client</td><td style="padding:10px 0;color:#0f172a;font-weight:600;border-bottom:1px solid #f1f5f9;">${inv.client_name}</td></tr>
      <tr><td style="padding:10px 0;color:#64748b;font-size:14px;border-bottom:1px solid #f1f5f9;">Outstanding</td><td style="padding:10px 0;color:#dc2626;font-weight:700;font-size:18px;border-bottom:1px solid #f1f5f9;">${formatAmount(outstanding)}</td></tr>
      <tr><td style="padding:10px 0;color:#64748b;font-size:14px;">Due Date</td><td style="padding:10px 0;color:#0f172a;font-weight:600;">${formatDate(inv.due_date)}</td></tr>
    </table>
  </div>`;
}

function buildSingleBillEmail(bill: VendorBillRow, outstanding: number, businessName: string): string {
  return `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px;">
    <div style="background:linear-gradient(135deg,#0f172a,#1e293b);border-radius:12px;padding:24px;margin-bottom:24px;">
      <h2 style="color:#fff;margin:0;">Vendor Payment Due</h2>
      <p style="color:#94a3b8;margin:8px 0 0;font-size:14px;">${businessName}</p>
    </div>
    <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
      <tr><td style="padding:10px 0;color:#64748b;font-size:14px;border-bottom:1px solid #f1f5f9;">Vendor</td><td style="padding:10px 0;color:#0f172a;font-weight:600;border-bottom:1px solid #f1f5f9;">${bill.vendor_name}</td></tr>
      <tr><td style="padding:10px 0;color:#64748b;font-size:14px;border-bottom:1px solid #f1f5f9;">Outstanding</td><td style="padding:10px 0;color:#dc2626;font-weight:700;font-size:18px;border-bottom:1px solid #f1f5f9;">${formatAmount(outstanding)}</td></tr>
      <tr><td style="padding:10px 0;color:#64748b;font-size:14px;">Due Date</td><td style="padding:10px 0;color:#0f172a;font-weight:600;">${formatDate(bill.due_date)}</td></tr>
    </table>
  </div>`;
}

function buildInvoiceTable(items: InvoiceRow[], color: string, label: string): string {
  if (!items.length) return "";
  const rows = items.map((inv) => {
    const outstanding = inv.amount - (inv.paid_amount || 0);
    return `<tr>
      <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#0f172a;font-size:14px;font-family:monospace;">${inv.invoice_number}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#0f172a;font-size:14px;">${inv.client_name}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#dc2626;font-weight:600;font-size:14px;">${formatAmount(outstanding)}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#475569;font-size:14px;">${formatDate(inv.due_date)}</td>
    </tr>`;
  }).join("");
  return `<div style="margin-bottom:24px;">
    <h3 style="color:${color};font-size:16px;margin:0 0 12px;">${label} (${items.length})</h3>
    <table style="width:100%;border-collapse:collapse;background:#fff;border-radius:8px;overflow:hidden;border:1px solid #e2e8f0;">
      <thead><tr style="background:#f8fafc;">
        <th style="padding:8px 12px;text-align:left;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;">Invoice #</th>
        <th style="padding:8px 12px;text-align:left;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;">Client</th>
        <th style="padding:8px 12px;text-align:left;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;">Outstanding</th>
        <th style="padding:8px 12px;text-align:left;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;">Due Date</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

function buildBillTable(items: VendorBillRow[], color: string, label: string): string {
  if (!items.length) return "";
  const rows = items.map((bill) => {
    const outstanding = bill.amount - (bill.paid_amount || 0);
    return `<tr>
      <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#0f172a;font-size:14px;">${bill.vendor_name}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#dc2626;font-weight:600;font-size:14px;">${formatAmount(outstanding)}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#475569;font-size:14px;">${formatDate(bill.due_date)}</td>
    </tr>`;
  }).join("");
  return `<div style="margin-bottom:24px;">
    <h3 style="color:${color};font-size:16px;margin:0 0 12px;">${label} (${items.length})</h3>
    <table style="width:100%;border-collapse:collapse;background:#fff;border-radius:8px;overflow:hidden;border:1px solid #e2e8f0;">
      <thead><tr style="background:#f8fafc;">
        <th style="padding:8px 12px;text-align:left;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;">Vendor</th>
        <th style="padding:8px 12px;text-align:left;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;">Outstanding</th>
        <th style="padding:8px 12px;text-align:left;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;">Due Date</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}
