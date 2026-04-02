import type { Invoice } from "./invoiceService";
import type { InvoiceCompanySettings } from "@/hooks/useInvoiceSettings";

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtRs(amount: number): string {
  if (!amount && amount !== 0) return "₹0";
  return `Rs.${Math.abs(amount).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtDate(value: any): string {
  if (!value) return "-";
  const d = value?.toDate ? value.toDate() : new Date(value);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

// ── Number to Indian Rupee Words ──────────────────────────────────────────────

function numberToWords(num: number): string {
  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function convert(n: number): string {
    if (n === 0) return "";
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
    if (n < 1000) return ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + convert(n % 100) : "");
    if (n < 100000) return convert(Math.floor(n / 1000)) + " Thousand" + (n % 1000 ? " " + convert(n % 1000) : "");
    if (n < 10000000) return convert(Math.floor(n / 100000)) + " Lakh" + (n % 100000 ? " " + convert(n % 100000) : "");
    return convert(Math.floor(n / 10000000)) + " Crore" + (n % 10000000 ? " " + convert(n % 10000000) : "");
  }

  const intPart = Math.floor(num);
  const paise = Math.round((num - intPart) * 100);
  let result = "Rupees " + (convert(intPart) || "Zero");
  if (paise > 0) result += " and " + convert(paise) + " Paise";
  return result + " Only";
}

// ── Fetch image as base64 data URL ────────────────────────────────────────────

async function fetchLogoBase64(url: string): Promise<{ data: string; format: string } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const format = blob.type.includes("png") ? "PNG" : "JPEG";
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve({ data: reader.result as string, format });
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// ── Main PDF Generator ────────────────────────────────────────────────────────

export async function generateInvoicePDF(
  invoice: Invoice,
  companyNameFallback = "UHD Design",
  companySettings?: InvoiceCompanySettings
): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");

  const co = companySettings;
  const companyName = co?.companyName || companyNameFallback;
  const companyTagline = co?.companyTagline || "Interior Design Studio";
  const companyAddress = [co?.companyAddress, co?.companyCity].filter(Boolean).join(", ");
  const companyContact = [co?.companyPhone, co?.companyEmail, co?.companyWebsite].filter(Boolean).join(" · ");
  const companyGstin = co?.companyGstin || "";

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 15;

  // ── 1. Header band ────────────────────────────────────────────────────────
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 42, "F");

  // Try to load logo
  let logoLoaded = false;
  if (co?.logoUrl) {
    const logo = await fetchLogoBase64(co.logoUrl);
    if (logo) {
      try {
        doc.addImage(logo.data, logo.format, margin, 6, 28, 28);
        logoLoaded = true;
      } catch {
        logoLoaded = false;
      }
    }
  }

  const textStartX = logoLoaded ? margin + 32 : margin;

  // Company name + tagline
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text(companyName, textStartX, 16);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(companyTagline, textStartX, 23);

  // INVOICE label + number
  doc.setFontSize(26);
  doc.setFont("helvetica", "bold");
  doc.text("INVOICE", pageW - margin, 18, { align: "right" });
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(invoice.invoiceNumber || "", pageW - margin, 27, { align: "right" });

  // ── 2. Company address strip ──────────────────────────────────────────────
  doc.setFillColor(30, 41, 59);
  doc.rect(0, 42, pageW, 14, "F");
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "normal");

  const stripParts = [
    companyAddress,
    companyContact,
    companyGstin ? `GSTIN: ${companyGstin}` : "",
  ].filter(Boolean).join("  ·  ");

  doc.text(stripParts || companyName, pageW / 2, 50, { align: "center" });

  let y = 64;

  // ── 3. Bill To + Invoice Meta (two columns) ───────────────────────────────
  const colMid = pageW / 2 + 5;

  // Bill To box
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, colMid - margin - 5, 44, 2, 2, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text("BILL TO", margin + 5, y + 7);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(invoice.clientName || "—", margin + 5, y + 15);

  if (invoice.clientAddress) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const addrLines = doc.splitTextToSize(invoice.clientAddress, colMid - margin - 15);
    doc.text(addrLines.slice(0, 3), margin + 5, y + 22);
  }

  if (invoice.clientGstin) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`GSTIN: ${invoice.clientGstin}`, margin + 5, y + 38);
  }

  // Invoice Meta box
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(colMid, y, pageW - colMid - margin, 44, 2, 2, "F");

  const metaX = colMid + 5;
  const metaValX = pageW - margin - 5;

  const drawMeta = (label: string, value: string, offsetY: number) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(label, metaX, y + offsetY);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(value, metaValX, y + offsetY, { align: "right" });
  };

  drawMeta("Invoice No.", invoice.invoiceNumber || "—", 9);
  drawMeta("Invoice Date", fmtDate(invoice.invoiceDate || invoice.createdAt), 17);
  drawMeta("Due Date", fmtDate(invoice.dueDate), 25);

  const statusColors: Record<string, [number, number, number]> = {
    paid: [22, 163, 74], partial: [217, 119, 6],
    overdue: [220, 38, 38], sent: [37, 99, 235], draft: [100, 116, 139],
  };
  const [sr, sg, sb] = statusColors[invoice.status] ?? [100, 116, 139];
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(sr, sg, sb);
  doc.text((invoice.status || "").toUpperCase(), metaValX, y + 37, { align: "right" });

  y += 52;

  // ── 4. Line Items Table ───────────────────────────────────────────────────
  const lineItems = invoice.lineItems?.length
    ? invoice.lineItems
    : [{ description: invoice.description || "Interior Design Services", qty: 1, unit: "lump sum", rate: invoice.amount, amount: invoice.amount }];

  const tableBody = lineItems.map((li, idx) => [
    String(idx + 1),
    li.description || "",
    String(li.qty ?? 1),
    li.unit || "",
    fmtRs(li.rate ?? 0),
    fmtRs(li.amount ?? (li.qty * li.rate)),
  ]);

  autoTable(doc, {
    startY: y,
    head: [["#", "Description", "Qty", "Unit", "Rate", "Amount"]],
    body: tableBody,
    margin: { left: margin, right: margin },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: "bold", fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [30, 30, 30] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 8, halign: "center" },
      1: { cellWidth: "auto" },
      2: { cellWidth: 12, halign: "center" },
      3: { cellWidth: 22, halign: "center" },
      4: { cellWidth: 30, halign: "right" },
      5: { cellWidth: 32, halign: "right", fontStyle: "bold" },
    },
    theme: "grid",
    tableLineColor: [226, 232, 240],
    tableLineWidth: 0.2,
  });

  y = (doc as any).lastAutoTable.finalY + 6;

  // ── 5. Totals block ───────────────────────────────────────────────────────
  const subtotal = lineItems.reduce((s, li) => s + (li.amount ?? (li.qty * li.rate)), 0);
  const taxPercent = invoice.taxPercent ?? 18;
  const taxAmount = invoice.taxAmount ?? (subtotal * taxPercent) / 100;
  const discountAmount = invoice.discountAmount ?? 0;
  const grandTotal = invoice.amount;

  const totalsX = pageW - margin - 75;
  const totalsW = 75;

  const drawTotalRow = (label: string, value: string, bold = false, dark = false) => {
    if (dark) {
      doc.setFillColor(15, 23, 42);
      doc.rect(totalsX, y - 3, totalsW, 9, "F");
      doc.setTextColor(255, 255, 255);
    } else {
      doc.setTextColor(bold ? 15 : 71, bold ? 23 : 85, bold ? 42 : 105);
    }
    doc.setFontSize(9);
    doc.setFont("helvetica", bold || dark ? "bold" : "normal");
    doc.text(label, totalsX + 4, y + 3);
    doc.text(value, totalsX + totalsW - 4, y + 3, { align: "right" });
    y += 10;
  };

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(totalsX, y, pageW - margin, y);
  y += 4;

  drawTotalRow("Subtotal", fmtRs(subtotal));
  if (invoice.taxType === "cgst_sgst") {
    drawTotalRow(`CGST (${taxPercent / 2}%)`, fmtRs(taxAmount / 2));
    drawTotalRow(`SGST (${taxPercent / 2}%)`, fmtRs(taxAmount / 2));
  } else {
    drawTotalRow(`IGST (${taxPercent}%)`, fmtRs(taxAmount));
  }
  if (discountAmount > 0) {
    doc.setTextColor(220, 38, 38);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("Discount", totalsX + 4, y + 3);
    doc.text(`- ${fmtRs(discountAmount)}`, totalsX + totalsW - 4, y + 3, { align: "right" });
    y += 10;
  }
  y += 2;
  drawTotalRow("Total Due", fmtRs(grandTotal), true, true);
  y += 4;

  // ── 6. Amount in Words ────────────────────────────────────────────────────
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(numberToWords(grandTotal), margin, y);
  y += 10;

  // ── 7. Bank Details ───────────────────────────────────────────────────────
  const bd = invoice.bankDetails;
  if (bd?.bankName && bd?.accountNo) {
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(margin, y, pageW / 2 - margin - 5, 38, 2, 2, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text("BANK DETAILS", margin + 5, y + 7);

    const bdLines = [
      `Bank: ${bd.bankName}`,
      `A/C No: ${bd.accountNo}`,
      `IFSC: ${bd.ifsc}`,
      `Branch: ${bd.branch}`,
      ...(bd.upi ? [`UPI: ${bd.upi}`] : []),
    ];
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(30, 30, 30);
    bdLines.forEach((line, i) => doc.text(line, margin + 5, y + 14 + i * 6));
    y += 44;
  }

  // ── 8. Notes ──────────────────────────────────────────────────────────────
  if (invoice.notes) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text("NOTES / TERMS", margin, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const noteLines = doc.splitTextToSize(invoice.notes, pageW - margin * 2);
    doc.text(noteLines.slice(0, 4), margin, y + 7);
    y += 7 + noteLines.slice(0, 4).length * 5 + 4;
  }

  // ── 9. Signature line ─────────────────────────────────────────────────────
  const sigX = pageW - margin - 50;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`For ${companyName}`, sigX, y, { align: "center" });
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.4);
  doc.line(sigX - 25, y + 16, sigX + 25, y + 16);
  doc.setFontSize(8);
  doc.text("Authorized Signatory", sigX, y + 22, { align: "center" });

  // ── 10. Footer ────────────────────────────────────────────────────────────
  const footerY = pageH - 10;
  doc.setFillColor(248, 250, 252);
  doc.rect(0, footerY - 5, pageW, 15, "F");
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Generated on ${new Date().toLocaleDateString("en-IN")} · ${companyName} · ${invoice.invoiceNumber || ""}`,
    pageW / 2, footerY + 2, { align: "center" }
  );

  doc.save(`Invoice-${invoice.invoiceNumber || invoice.id}.pdf`);
}
