import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { verifyAuth, verifyCronSecret, verifyTenantAccess } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rateLimit";

interface FollowUpRow {
  id: string;
  lead_id: string;
  type: string;
  scheduled_at: string;
  status: string;
  notes?: string;
  last_reminder_sent_at?: string | null;
}

interface LeadRow {
  id: string;
  name: string;
  phone: string;
  email: string;
  assigned_to?: string;
}

interface EmployeeRow {
  id: string;
  name: string;
  email: string;
}

export async function POST(req: NextRequest) {
  try {
    const rateLimited = rateLimit(req, { max: 3, windowMs: 60_000, keyPrefix: "followup-rem" });
    if (rateLimited) return rateLimited;

    const isCron = verifyCronSecret(req);
    if (!isCron) {
      const { user: authUser, response: authError } = await verifyAuth(req);
      if (authError) return authError;

      const body = await req.json();
      const tenantId = body.tenantId;
      if (!tenantId) {
        return NextResponse.json({ success: false, error: "Missing tenantId" }, { status: 400 });
      }

      const hasAccess = await verifyTenantAccess(authUser!.id, tenantId);
      if (!hasAccess) {
        return NextResponse.json({ error: "Forbidden: not a member of this tenant" }, { status: 403 });
      }
      return await processFollowUpReminders(tenantId);
    }

    const { tenantId } = await req.json();
    if (!tenantId) {
      return NextResponse.json({ success: false, error: "Missing tenantId" }, { status: 400 });
    }
    return await processFollowUpReminders(tenantId);
  } catch (error) {
    console.error("Follow-up reminder error:", error);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}

async function processFollowUpReminders(tenantId: string) {
  const supabase = getSupabaseAdmin();

  const { data: followUps } = await supabase
    .from("follow_ups")
    .select("id,lead_id,type,scheduled_at,status,notes,last_reminder_sent_at")
    .eq("tenant_id", tenantId)
    .eq("status", "pending");

  if (!followUps?.length) {
    return NextResponse.json({ success: true, sent: 0, totalFollowUps: 0, overdueCount: 0, todayCount: 0 });
  }

  const now = new Date();
  const nowMs = now.getTime();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayEnd = new Date(todayStart.getTime() + 86400000);

  const overdue: FollowUpRow[] = [];
  const dueToday: FollowUpRow[] = [];

  for (const fu of followUps as FollowUpRow[]) {
    if (fu.last_reminder_sent_at) {
      const lastMs = new Date(fu.last_reminder_sent_at).getTime();
      if (nowMs - lastMs < 22 * 60 * 60 * 1000) continue;
    }
    const scheduledMs = new Date(fu.scheduled_at).getTime();
    if (scheduledMs > 0 && scheduledMs < todayStart.getTime()) {
      overdue.push(fu);
    } else if (scheduledMs >= todayStart.getTime() && scheduledMs < todayEnd.getTime()) {
      dueToday.push(fu);
    }
  }

  if (!overdue.length && !dueToday.length) {
    return NextResponse.json({ success: true, sent: 0, totalFollowUps: 0, overdueCount: 0, todayCount: 0 });
  }

  const allFollowUps = [...overdue, ...dueToday];
  const leadIds = [...new Set(allFollowUps.map((f) => f.lead_id))];

  const { data: leadsData } = await supabase
    .from("leads")
    .select("id,name,phone,email,assigned_to")
    .in("id", leadIds);

  const leadMap = new Map<string, LeadRow>();
  (leadsData || []).forEach((l: any) => leadMap.set(l.id, l));

  const employeeIds = [...new Set(
    Array.from(leadMap.values()).map((l) => l.assigned_to).filter(Boolean) as string[]
  )];

  const employeeMap = new Map<string, EmployeeRow>();
  if (employeeIds.length) {
    const { data: emps } = await supabase
      .from("employees")
      .select("id,name,email")
      .in("id", employeeIds);
    (emps || []).forEach((e: any) => employeeMap.set(e.id, e));
  }

  const { data: tenantData } = await supabase
    .from("tenants")
    .select("email,name")
    .eq("id", tenantId)
    .single();

  const fallbackEmail = tenantData?.email || process.env.GMAIL_USER;
  const businessName = tenantData?.name || "Interior Studio";

  const recipientGroups = new Map<string, { overdue: FollowUpRow[]; today: FollowUpRow[] }>();
  for (const fu of allFollowUps) {
    const lead = leadMap.get(fu.lead_id);
    const assignedEmp = lead?.assigned_to ? employeeMap.get(lead.assigned_to) : null;
    const recipientEmail = assignedEmp?.email || fallbackEmail;
    if (!recipientEmail) continue;

    if (!recipientGroups.has(recipientEmail)) {
      recipientGroups.set(recipientEmail, { overdue: [], today: [] });
    }
    const group = recipientGroups.get(recipientEmail)!;
    if (overdue.includes(fu)) group.overdue.push(fu);
    else group.today.push(fu);
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
  });

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" });

  const buildTable = (items: FollowUpRow[], color: string, label: string) => {
    if (!items.length) return "";
    const rows = items.map((fu) => {
      const lead = leadMap.get(fu.lead_id);
      return `<tr>
        <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#0f172a;font-size:14px;">${lead?.name || "Unknown"}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#475569;font-size:14px;">${lead?.phone || "-"}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#475569;font-size:14px;text-transform:capitalize;">${fu.type.replace(/_/g, " ")}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#475569;font-size:14px;">${formatDate(fu.scheduled_at)}</td>
      </tr>`;
    }).join("");
    return `<div style="margin-bottom:24px;">
      <h3 style="color:${color};font-size:16px;margin:0 0 12px;">${label} (${items.length})</h3>
      <table style="width:100%;border-collapse:collapse;background:#fff;border-radius:8px;overflow:hidden;border:1px solid #e2e8f0;">
        <thead><tr style="background:#f8fafc;">
          <th style="padding:8px 12px;text-align:left;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;">Client</th>
          <th style="padding:8px 12px;text-align:left;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;">Phone</th>
          <th style="padding:8px 12px;text-align:left;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;">Type</th>
          <th style="padding:8px 12px;text-align:left;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;">Scheduled</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  };

  let sentCount = 0;
  for (const [email, group] of recipientGroups) {
    const totalCount = group.overdue.length + group.today.length;
    await transporter.sendMail({
      from: `"${businessName} - Reminders" <${process.env.GMAIL_USER}>`,
      to: email,
      subject: `Follow-up Reminder: ${totalCount} pending follow-up${totalCount > 1 ? "s" : ""}`,
      html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px;">
        <div style="background:linear-gradient(135deg,#0f172a,#1e293b);border-radius:12px;padding:24px;margin-bottom:24px;">
          <h2 style="color:#fff;margin:0;">Follow-up Reminders</h2>
          <p style="color:#94a3b8;margin:8px 0 0;font-size:14px;">You have ${totalCount} follow-up${totalCount > 1 ? "s" : ""} that need attention.</p>
        </div>
        ${buildTable(group.overdue, "#dc2626", "Overdue Follow-ups")}
        ${buildTable(group.today, "#d97706", "Due Today")}
        <p style="color:#64748b;font-size:13px;margin-top:24px;">Log in to your dashboard to manage these follow-ups.</p>
      </div>`,
    });
    sentCount++;
  }

  // Stamp last_reminder_sent_at
  if (sentCount > 0) {
    const ts = new Date().toISOString();
    const ids = allFollowUps.map((f) => f.id);
    await supabase.from("follow_ups").update({ last_reminder_sent_at: ts }).in("id", ids);
  }

  return NextResponse.json({
    success: true,
    sent: sentCount,
    totalFollowUps: allFollowUps.length,
    overdueCount: overdue.length,
    todayCount: dueToday.length,
  });
}
