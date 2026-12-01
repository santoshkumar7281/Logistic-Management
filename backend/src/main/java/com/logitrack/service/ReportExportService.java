package com.logitrack.service;

import com.logitrack.dto.AnalyticsAndAiDtos.DriverPerformanceRowDto;
import com.logitrack.dto.AnalyticsAndAiDtos.ReportSummaryDto;
import com.logitrack.dto.ShipmentDtos.ShipmentDetailDto;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

@Service
public class ReportExportService {

    private static final DateTimeFormatter TS_FMT =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm 'UTC'").withZone(ZoneOffset.UTC);

    public byte[] exportReportCsv(ReportSummaryDto report) {
        StringBuilder sb = new StringBuilder();
        sb.append("LogiTrack Operational & Revenue Report\n");
        sb.append("Period,").append(csvEscape(report.period())).append('\n');
        sb.append("Generated At,").append(csvEscape(TS_FMT.format(report.generatedAt()))).append('\n');
        sb.append("Total Shipments,").append(report.totalShipmentsInPeriod()).append('\n');
        sb.append("Delivered Shipments,").append(report.deliveredInPeriod()).append('\n');
        sb.append("Failed Deliveries,").append(report.failedInPeriod()).append('\n');
        sb.append("Cancelled Shipments,").append(report.cancelledInPeriod()).append('\n');
        sb.append("Success Rate (%),").append(String.format("%.2f", report.deliverySuccessRatePercent())).append('\n');
        sb.append("Total Revenue (INR),").append(report.revenueInPeriod()).append("\n\n");

        sb.append("Driver ID,Driver Name,Vehicle Registration,Completed Deliveries,Failed Deliveries,Success Rate (%),Rating\n");
        for (DriverPerformanceRowDto row : report.driverPerformance()) {
            sb.append(row.driverId()).append(',')
              .append(csvEscape(row.driverName())).append(',')
              .append(csvEscape(row.vehicleRegistration())).append(',')
              .append(row.completedDeliveries()).append(',')
              .append(row.failedDeliveries()).append(',')
              .append(String.format("%.2f", row.successRatePercent())).append(',')
              .append(row.rating()).append('\n');
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    public byte[] exportReportPdf(ReportSummaryDto report) {
        List<String> lines = new ArrayList<>();
        lines.add("LOGITRACK - INTELLIGENT LOGISTICS PLATFORM");
        lines.add("Operational & Revenue Analytics Report (" + report.period() + ")");
        lines.add("Generated: " + TS_FMT.format(report.generatedAt()));
        lines.add("----------------------------------------------------------------------");
        lines.add("Total Shipments    : " + report.totalShipmentsInPeriod());
        lines.add("Delivered          : " + report.deliveredInPeriod());
        lines.add("Failed Deliveries  : " + report.failedInPeriod());
        lines.add("Cancelled          : " + report.cancelledInPeriod());
        lines.add("Success Rate       : " + String.format("%.2f%%", report.deliverySuccessRatePercent()));
        lines.add("Revenue (INR)      : Rs. " + report.revenueInPeriod());
        lines.add("----------------------------------------------------------------------");
        lines.add("DRIVER PERFORMANCE SUMMARY:");
        for (DriverPerformanceRowDto d : report.driverPerformance()) {
            lines.add(String.format(" - %s (%s): Completed=%d | Failed=%d | Success=%.1f%% | Rating=%s",
                    d.driverName(), d.vehicleRegistration(), d.completedDeliveries(),
                    d.failedDeliveries(), d.successRatePercent(), d.rating()));
        }
        return renderSimplePdfDocument(lines);
    }

    public byte[] generateShipmentReceiptPdf(ShipmentDetailDto s) {
        List<String> lines = new ArrayList<>();
        lines.add("LOGITRACK OFFICIAL SHIPMENT RECEIPT / TAX INVOICE");
        lines.add("----------------------------------------------------------------------");
        lines.add("Tracking Number    : " + s.trackingNumber());
        lines.add("Booking Timestamp  : " + TS_FMT.format(s.createdAt()));
        lines.add("Shipment Status    : " + s.shipmentStatus());
        lines.add("Payment Status     : " + s.paymentStatus());
        lines.add("Priority Tier      : " + s.priority() + " (" + s.packageCategory() + ")");
        lines.add("----------------------------------------------------------------------");
        lines.add("Sender (Customer)  : " + s.customerName() + " (" + s.customerPhone() + ")");
        lines.add("Pickup Origin      : " + s.pickupAddress().addressLine() + ", "
                + s.pickupAddress().city() + " - " + s.pickupAddress().postalCode());
        lines.add("Recipient          : " + s.recipientName() + " (" + s.recipientPhone() + ")");
        lines.add("Delivery Address   : " + s.deliveryAddress().addressLine() + ", "
                + s.deliveryAddress().city() + " - " + s.deliveryAddress().postalCode());
        lines.add("----------------------------------------------------------------------");
        lines.add("Package Contents   : " + s.packageDescription());
        lines.add(String.format("Dimensions & Wt    : %s kg | %sx%sx%s cm | Distance: %s km",
                s.weight(), s.length(), s.width(), s.height(), s.distanceKm()));
        lines.add("TOTAL AMOUNT (INR) : Rs. " + s.shippingCost());
        lines.add("----------------------------------------------------------------------");
        lines.add("Thank you for shipping with LogiTrack.");
        return renderSimplePdfDocument(lines);
    }

    /**
     * Generates a standards-compliant PDF 1.4 binary document with Helvetica Type1 font
     * and exact byte-offset xref table (zero external font/native dependencies).
     */
    private byte[] renderSimplePdfDocument(List<String> lines) {
        StringBuilder stream = new StringBuilder();
        stream.append("BT\n/F1 11 Tf\n50 760 Td\n15 TL\n");
        int maxLines = Math.min(lines.size(), 44);
        for (int i = 0; i < maxLines; i++) {
            String sanitized = sanitizePdfText(lines.get(i));
            stream.append('(').append(sanitized).append(") Tj T*\n");
        }
        stream.append("ET\n");
        byte[] contentBytes = stream.toString().getBytes(StandardCharsets.US_ASCII);

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        List<Integer> offsets = new ArrayList<>();

        writeAscii(out, "%PDF-1.4\n");

        offsets.add(out.size());
        writeAscii(out, "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

        offsets.add(out.size());
        writeAscii(out, "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

        offsets.add(out.size());
        writeAscii(out, "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
                + "/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n");

        offsets.add(out.size());
        writeAscii(out, "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n");

        offsets.add(out.size());
        writeAscii(out, "5 0 obj\n<< /Length " + contentBytes.length + " >>\nstream\n");
        out.writeBytes(contentBytes);
        writeAscii(out, "\nendstream\nendobj\n");

        int xrefStart = out.size();
        writeAscii(out, "xref\n0 6\n0000000000 65535 f \n");
        for (int off : offsets) {
            writeAscii(out, String.format("%010d 00000 n \n", off));
        }
        writeAscii(out, "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xrefStart + "\n%%EOF\n");
        return out.toByteArray();
    }

    private void writeAscii(ByteArrayOutputStream out, String text) {
        out.writeBytes(text.getBytes(StandardCharsets.US_ASCII));
    }

    private String sanitizePdfText(String raw) {
        if (raw == null) return "";
        String ascii = raw.replace("₹", "Rs. ")
                .replaceAll("[^\\x20-\\x7E]", " ");
        return ascii.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)");
    }

    private String csvEscape(String val) {
        if (val == null) return "";
        if (val.contains(",") || val.contains("\"") || val.contains("\n")) {
            return "\"" + val.replace("\"", "\"\"") + "\"";
        }
        return val;
    }
}

