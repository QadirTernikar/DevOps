const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const jwt = require("jsonwebtoken");
const { createApp } = require("../app");

const config = {
    JWT_SECRET: "test-secret-that-is-long-enough-for-the-test-suite",
    ADMIN_USERNAME: "test-admin",
    ADMIN_PASSWORD: "test-admin-password",
    CORS_ORIGIN: "http://localhost:8080",
};
const studentId = "507f1f77bcf86cd799439011";
const otherStudentId = "507f1f77bcf86cd799439012";
let server;
let baseUrl;

const UserModel = {
    findOne: async () => ({ _id: studentId, password: "$2b$10$invalid-hash" }),
};
const DocumentModel = {
    find: () => ({ populate: async () => [] }),
    findById: async () => null,
    findByIdAndDelete: async () => null,
};

function token(role, subject) {
    return jwt.sign({ role }, config.JWT_SECRET, {
        subject,
        issuer: "devops-documents",
        expiresIn: "1h",
    });
}

before(async () => {
    const app = createApp({ env: config, UserModel, DocumentModel });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("admin document endpoints require an admin token", async () => {
    const unauthenticated = await fetch(`${baseUrl}/admin/documents`);
    assert.equal(unauthenticated.status, 401);

    const studentRequest = await fetch(`${baseUrl}/admin/documents`, {
        headers: { authorization: `Bearer ${token("student", studentId)}` },
    });
    assert.equal(studentRequest.status, 403);
});

test("students can only read documents belonging to their token subject", async () => {
    const response = await fetch(`${baseUrl}/student/documents/${otherStudentId}`, {
        headers: { authorization: `Bearer ${token("student", studentId)}` },
    });
    assert.equal(response.status, 403);
});

test("document uploads require authentication and reject mismatched file content", async () => {
    const unauthenticated = await fetch(`${baseUrl}/student/upload`, { method: "POST" });
    assert.equal(unauthenticated.status, 401);

    const form = new FormData();
    form.append("document", new Blob(["not a PDF"]), "document.pdf");
    const response = await fetch(`${baseUrl}/student/upload`, {
        method: "POST",
        headers: { authorization: `Bearer ${token("student", studentId)}` },
        body: form,
    });
    assert.equal(response.status, 400);
});

test("admin login issues a role-scoped token only for configured credentials", async () => {
    const rejected = await fetch(`${baseUrl}/admin/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: "admin", password: "admin" }),
    });
    assert.equal(rejected.status, 401);

    const accepted = await fetch(`${baseUrl}/admin/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: config.ADMIN_USERNAME, password: config.ADMIN_PASSWORD }),
    });
    assert.equal(accepted.status, 200);
    assert.equal(typeof (await accepted.json()).token, "string");
});
