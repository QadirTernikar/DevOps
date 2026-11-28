require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const sharp = require("sharp");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const cors = require("cors");
const crypto = require("crypto");
const path = require("path");
const { PDFDocument } = require("pdf-lib");

const userSchema = new mongoose.Schema({
    firstName: String,
    lastName: String,
    srn: String,
    mobileNumber: String,
    email: { type: String, unique: true },
    password: String,
});

const documentSchema = new mongoose.Schema({
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    fileData: { type: Buffer, required: true },
    fileType: { type: String, required: true },
    status: { type: String, default: "Pending", enum: ["Pending", "Verified", "Rejected"] },
});

const User = mongoose.models.User || mongoose.model("User", userSchema);
const Document = mongoose.models.Document || mongoose.model("Document", documentSchema);
const allowedFileTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);
const maxFileSize = 10 * 1024 * 1024;
const tokenIssuer = "devops-documents";

function constantTimeEqual(left, right) {
    const leftHash = crypto.createHash("sha256").update(String(left)).digest();
    const rightHash = crypto.createHash("sha256").update(String(right)).digest();
    return crypto.timingSafeEqual(leftHash, rightHash);
}

function validateRuntimeConfig(env) {
    for (const key of ["MONGODB_URI", "JWT_SECRET", "ADMIN_USERNAME", "ADMIN_PASSWORD"]) {
        if (!env[key]) throw new Error(`Missing required environment variable: ${key}`);
    }
    if (env.JWT_SECRET.length < 32) {
        throw new Error("JWT_SECRET must be at least 32 characters long");
    }
}

function asyncRoute(handler) {
    return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function createApp({ env = process.env, UserModel = User, DocumentModel = Document } = {}) {
    if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
        throw new Error("JWT_SECRET must be configured with at least 32 characters");
    }
    if (!env.ADMIN_USERNAME || !env.ADMIN_PASSWORD) {
        throw new Error("ADMIN_USERNAME and ADMIN_PASSWORD must be configured");
    }

    const app = express();
    const origins = (env.CORS_ORIGIN || "http://localhost:8080,http://127.0.0.1:8080")
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);

    app.disable("x-powered-by");
    app.use(cors({ origin: origins }));
    app.use(express.json({ limit: "100kb" }));

    const upload = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: maxFileSize, files: 1 },
        fileFilter: (req, file, callback) => callback(null, allowedFileTypes.has(file.mimetype)),
    });

    const authenticate = (role) => (req, res, next) => {
        const authorization = req.get("authorization") || "";
        const [scheme, token] = authorization.split(" ");
        if (scheme !== "Bearer" || !token) {
            return res.status(401).json({ error: "Authentication required" });
        }

        try {
            const payload = jwt.verify(token, env.JWT_SECRET, {
                algorithms: ["HS256"],
                issuer: tokenIssuer,
            });
            if (payload.role !== role) {
                return res.status(403).json({ error: "Forbidden" });
            }
            req.auth = payload;
            return next();
        } catch {
            return res.status(401).json({ error: "Invalid or expired token" });
        }
    };

    app.post("/student/register", asyncRoute(async (req, res) => {
        const { firstName, lastName, srn, mobileNumber, email, password } = req.body || {};
        if (![firstName, lastName, srn, mobileNumber, email, password].every(
            (value) => typeof value === "string" && value.trim()
        )) {
            return res.status(400).json({ error: "All registration fields are required" });
        }

        try {
            const user = new UserModel({
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                srn: srn.trim(),
                mobileNumber: mobileNumber.trim(),
                email: email.trim().toLowerCase(),
                password: await bcrypt.hash(password, 10),
            });
            await user.save();
            return res.status(201).json({ message: "Registration successful" });
        } catch (error) {
            if (error.code === 11000) return res.status(409).json({ error: "Email is already registered" });
            throw error;
        }
    }));

    app.post("/student/login", asyncRoute(async (req, res) => {
        const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
        const password = typeof req.body?.password === "string" ? req.body.password : "";
        const user = await UserModel.findOne({ email });
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ error: "Invalid email or password" });
        }

        const token = jwt.sign({ role: "student" }, env.JWT_SECRET, {
            subject: user._id.toString(),
            expiresIn: "1h",
            issuer: tokenIssuer,
        });
        return res.status(200).json({ token, userId: user._id });
    }));

    app.post("/admin/login", (req, res) => {
        const username = typeof req.body?.username === "string" ? req.body.username : "";
        const password = typeof req.body?.password === "string" ? req.body.password : "";
        if (!constantTimeEqual(username, env.ADMIN_USERNAME) ||
            !constantTimeEqual(password, env.ADMIN_PASSWORD)) {
            return res.status(401).json({ error: "Invalid username or password" });
        }

        const token = jwt.sign({ role: "admin" }, env.JWT_SECRET, {
            subject: "admin",
            expiresIn: "1h",
            issuer: tokenIssuer,
        });
        return res.status(200).json({ token });
    });

    app.post("/student/upload", authenticate("student"), upload.single("document"), asyncRoute(async (req, res) => {
        if (!req.file) return res.status(400).json({ error: "A PDF, JPEG, or PNG document is required" });

        const buffer = req.file.buffer;
        const isPdf = req.file.mimetype === "application/pdf" && buffer.subarray(0, 5).toString() === "%PDF-";
        const isJpeg = req.file.mimetype === "image/jpeg" && buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
        const isPng = req.file.mimetype === "image/png" &&
            buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
        if (!isPdf && !isJpeg && !isPng) {
            return res.status(400).json({ error: "The document content does not match its file type" });
        }

        const document = new DocumentModel({
            studentId: req.auth.sub,
            fileData: buffer,
            fileType: req.file.mimetype,
            status: "Pending",
        });
        await document.save();
        return res.status(201).json({ message: "Document uploaded successfully" });
    }));

    app.get("/student/documents/:id", authenticate("student"), asyncRoute(async (req, res) => {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ error: "Invalid student ID" });
        }
        if (req.auth.sub !== req.params.id) return res.status(403).json({ error: "Forbidden" });

        const documents = await DocumentModel.find({ studentId: req.auth.sub });
        return res.status(200).json(documents.map((doc) => ({
            _id: doc._id,
            fileData: doc.fileData.toString("base64"),
            fileType: doc.fileType,
            status: doc.status,
        })));
    }));

    app.get("/admin/documents", authenticate("admin"), asyncRoute(async (req, res) => {
        const documents = await DocumentModel.find().populate("studentId", "firstName lastName email");
        return res.status(200).json(documents.map((doc) => ({
            _id: doc._id,
            studentId: doc.studentId,
            fileData: doc.fileData.toString("base64"),
            fileType: doc.fileType,
            status: doc.status,
        })));
    }));

    app.post("/admin/verify/:id", authenticate("admin"), asyncRoute(async (req, res) => {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ error: "Invalid document ID" });
        }
        const document = await DocumentModel.findById(req.params.id);
        if (!document) return res.status(404).json({ error: "Document not found" });
        if (document.status !== "Pending") return res.status(409).json({ error: "Only pending documents can be verified" });

        if (document.fileType === "application/pdf") {
            const pdf = await PDFDocument.load(document.fileData);
            const logo = await pdf.embedPng(await sharp(path.join(__dirname, "logo.png")).png().toBuffer());
            const firstPage = pdf.getPages()[0];
            const { width } = firstPage.getSize();
            firstPage.drawImage(logo, { x: width - 60, y: 10, width: 50, height: 50 });
            document.fileData = Buffer.from(await pdf.save());
        } else {
            document.fileData = await sharp(document.fileData)
                .composite([{ input: path.join(__dirname, "logo.png"), gravity: "southeast" }])
                .toBuffer();
        }
        document.status = "Verified";
        await document.save();
        return res.status(200).json({ message: "Document verified successfully" });
    }));

    app.delete("/admin/reject/:id", authenticate("admin"), asyncRoute(async (req, res) => {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ error: "Invalid document ID" });
        }
        const document = await DocumentModel.findByIdAndDelete(req.params.id);
        if (!document) return res.status(404).json({ error: "Document not found" });
        return res.status(200).json({ message: "Document rejected and removed" });
    }));

    app.use((error, req, res, next) => {
        if (res.headersSent) return next(error);
        if (error instanceof multer.MulterError) {
            const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
            return res.status(status).json({ error: "Invalid upload" });
        }
        console.error("Request failed:", error.message);
        return res.status(500).json({ error: "Internal server error" });
    });

    return app;
}

async function start() {
    validateRuntimeConfig(process.env);
    await mongoose.connect(process.env.MONGODB_URI);
    const app = createApp();
    const port = Number(process.env.PORT) || 5000;
    app.listen(port, "127.0.0.1", () => console.log(`Backend listening on port ${port}`));
}

if (require.main === module) {
    start().catch((error) => {
        console.error("Backend startup failed:", error.message);
        process.exitCode = 1;
    });
}

module.exports = { createApp };
