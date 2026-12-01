package com.logitrack.support;

import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import org.springframework.mail.javamail.JavaMailSenderImpl;

import java.io.*;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.Properties;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Lightweight RFC-5321 TCP SMTP test server supporting EHLO, AUTH LOGIN / PLAIN,
 * MAIL FROM, RCPT TO, DATA (full MIME capture), and configurable 535 auth rejection.
 */
public class EmbeddedSmtpTestServer implements AutoCloseable {

    private static final Pattern SIX_DIGIT_OTP = Pattern.compile("\\b(\\d{6})\\b");

    public record CapturedEmail(String mailFrom, String rcptTo, String subject, String decodedBody, String rawMime) {
        public String extractOtp() {
            // Match the 6-digit OTP inside the HTML box or plain-text line
            Matcher boxMatcher = Pattern.compile(">(\\d{6})</span>").matcher(decodedBody);
            if (boxMatcher.find()) {
                return boxMatcher.group(1);
            }
            Matcher m = SIX_DIGIT_OTP.matcher(decodedBody);
            while (m.find()) {
                String candidate = m.group(1);
                if (!"000000".equals(candidate) && !"202600".equals(candidate)) {
                    return candidate;
                }
            }
            throw new IllegalStateException("No 6-digit OTP found in captured email body: " + decodedBody);
        }
    }

    private final ServerSocket serverSocket;
    private final ExecutorService executor = Executors.newCachedThreadPool();
    private final List<CapturedEmail> capturedEmails = new CopyOnWriteArrayList<>();
    private final String expectedUsername;
    private final String expectedPassword;
    private volatile boolean running = true;
    private volatile boolean rejectAuth = false;

    public EmbeddedSmtpTestServer(String expectedUsername, String expectedPassword) throws IOException {
        this.expectedUsername = expectedUsername;
        this.expectedPassword = expectedPassword;
        this.serverSocket = new ServerSocket(0, 20, InetAddress.getByName("127.0.0.1"));
        executor.submit(this::acceptLoop);
    }

    public int getPort() {
        return serverSocket.getLocalPort();
    }

    public void setRejectAuth(boolean rejectAuth) {
        this.rejectAuth = rejectAuth;
    }

    public void clearMessages() {
        capturedEmails.clear();
    }

    public List<CapturedEmail> getCapturedEmails() {
        return capturedEmails;
    }

    public CapturedEmail getLatestEmail() {
        if (capturedEmails.isEmpty()) {
            throw new IllegalStateException("No SMTP email received by EmbeddedSmtpTestServer.");
        }
        return capturedEmails.get(capturedEmails.size() - 1);
    }

    public JavaMailSenderImpl buildMailSender(String username, String password) {
        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        sender.setHost("127.0.0.1");
        sender.setPort(getPort());
        sender.setUsername(username);
        sender.setPassword(password);
        sender.setDefaultEncoding("UTF-8");
        Properties props = sender.getJavaMailProperties();
        props.put("mail.transport.protocol", "smtp");
        props.put("mail.smtp.auth", "true");
        props.put("mail.smtp.starttls.enable", "false");
        props.put("mail.smtp.connectiontimeout", "4000");
        props.put("mail.smtp.timeout", "4000");
        return sender;
    }

    private void acceptLoop() {
        while (running) {
            try {
                Socket client = serverSocket.accept();
                executor.submit(() -> handleClient(client));
            } catch (IOException ignored) {
                if (!running) break;
            }
        }
    }

    private void handleClient(Socket socket) {
        try (socket;
             BufferedReader in = new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8));
             PrintWriter out = new PrintWriter(new OutputStreamWriter(socket.getOutputStream(), StandardCharsets.UTF_8), true)) {

            sendLine(out, "220 localhost ESMTP LogiTrackTestServer");

            String mailFrom = "";
            String rcptTo = "";
            String line;
            while ((line = in.readLine()) != null) {
                String upper = line.toUpperCase();
                if (upper.startsWith("EHLO") || upper.startsWith("HELO")) {
                    sendLine(out, "250-localhost Hello");
                    sendLine(out, "250 AUTH LOGIN PLAIN");
                } else if (upper.startsWith("AUTH PLAIN")) {
                    String b64 = line.length() > 11 ? line.substring(11).trim() : in.readLine();
                    String decoded = new String(Base64.getDecoder().decode(b64), StandardCharsets.UTF_8);
                    String[] parts = decoded.split("\0");
                    String user = parts.length >= 2 ? parts[parts.length - 2] : "";
                    String pass = parts.length >= 3 ? parts[parts.length - 1] : "";
                    if (rejectAuth || !expectedUsername.equals(user) || !expectedPassword.equals(pass)) {
                        sendLine(out, "535 5.7.8 Username and Password not accepted");
                    } else {
                        sendLine(out, "235 2.7.0 Accepted");
                    }
                } else if (upper.startsWith("AUTH LOGIN")) {
                    sendLine(out, "334 VXNlcm5hbWU6");
                    String userB64 = in.readLine();
                    sendLine(out, "334 UGFzc3dvcmQ6");
                    String passB64 = in.readLine();
                    String user = userB64 != null ? new String(Base64.getDecoder().decode(userB64.trim()), StandardCharsets.UTF_8) : "";
                    String pass = passB64 != null ? new String(Base64.getDecoder().decode(passB64.trim()), StandardCharsets.UTF_8) : "";
                    if (rejectAuth || !expectedUsername.equals(user) || !expectedPassword.equals(pass)) {
                        sendLine(out, "535 5.7.8 Username and Password not accepted");
                    } else {
                        sendLine(out, "235 2.7.0 Accepted");
                    }
                } else if (upper.startsWith("MAIL FROM:")) {
                    mailFrom = line.substring(10).trim();
                    sendLine(out, "250 2.1.0 OK");
                } else if (upper.startsWith("RCPT TO:")) {
                    rcptTo = line.substring(8).trim();
                    sendLine(out, "250 2.1.5 OK");
                } else if (upper.equals("DATA")) {
                    sendLine(out, "354 End data with <CR><LF>.<CR><LF>");
                    StringBuilder raw = new StringBuilder();
                    String dataLine;
                    while ((dataLine = in.readLine()) != null) {
                        if (".".equals(dataLine)) break;
                        if (dataLine.startsWith("..")) {
                            dataLine = dataLine.substring(1);
                        }
                        raw.append(dataLine).append("\r\n");
                    }
                    String rawMime = raw.toString();
                    CapturedEmail parsed = parseMime(mailFrom, rcptTo, rawMime);
                    capturedEmails.add(parsed);
                    sendLine(out, "250 2.0.0 OK queued");
                } else if (upper.startsWith("RSET")) {
                    mailFrom = "";
                    rcptTo = "";
                    sendLine(out, "250 2.0.0 Reset OK");
                } else if (upper.startsWith("NOOP")) {
                    sendLine(out, "250 2.0.0 OK");
                } else if (upper.startsWith("QUIT")) {
                    sendLine(out, "221 2.0.0 Bye");
                    break;
                } else {
                    sendLine(out, "250 OK");
                }
            }
        } catch (Exception ignored) {
        }
    }

    private CapturedEmail parseMime(String from, String to, String rawMime) {
        try {
            MimeMessage msg = new MimeMessage(
                    Session.getInstance(new Properties()),
                    new ByteArrayInputStream(rawMime.getBytes(StandardCharsets.UTF_8))
            );
            String subject = msg.getSubject() != null ? msg.getSubject() : "";
            StringBuilder body = new StringBuilder();
            extractPartText(msg.getContent(), body);
            return new CapturedEmail(from, to, subject, body.toString(), rawMime);
        } catch (Exception ex) {
            return new CapturedEmail(from, to, "", rawMime, rawMime);
        }
    }

    private void extractPartText(Object content, StringBuilder out) throws Exception {
        if (content instanceof String s) {
            out.append(s).append("\n");
        } else if (content instanceof MimeMultipart mp) {
            for (int i = 0; i < mp.getCount(); i++) {
                extractPartText(mp.getBodyPart(i).getContent(), out);
            }
        }
    }

    private void sendLine(PrintWriter out, String text) {
        out.print(text + "\r\n");
        out.flush();
    }

    @Override
    public void close() {
        running = false;
        try {
            serverSocket.close();
        } catch (IOException ignored) {}
        executor.shutdownNow();
    }
}
