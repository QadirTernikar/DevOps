function apiBaseUrl() {
    if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
        return `${window.location.protocol}//${window.location.hostname}:5000`;
    }
    return `${window.location.origin}/api`;
}

document.addEventListener("DOMContentLoaded", async () => {
    const tableBody = document.getElementById("adminTable").querySelector("tbody");
    const token = localStorage.getItem("adminToken");
    if (!token) {
        window.location.href = "admin_login.html";
        return;
    }

    try {
const response = await fetch(`${apiBaseUrl()}/admin/documents`, {
    headers: { Authorization: `Bearer ${token}` },
});

        if (!response.ok) {
            throw new Error("Failed to fetch documents");
        }

        const documents = await response.json();

        documents.forEach((doc) => {
            const row = document.createElement("tr");

            // Student Details
            const studentCell = document.createElement("td");
            const student = doc.studentId;
            studentCell.textContent = student
                ? `${student.firstName} ${student.lastName} (${student.email})`
                : "Unknown student";
            row.appendChild(studentCell);

            // Document Link
            const docCell = document.createElement("td");
            const docLink = document.createElement("a");

            const blob = new Blob([Uint8Array.from(atob(doc.fileData), (c) => c.charCodeAt(0))], {
                type: doc.fileType,
            });
            const blobUrl = URL.createObjectURL(blob);

            docLink.href = blobUrl;
            docLink.textContent = "View Document";
            docLink.target = "_blank";
            docCell.appendChild(docLink);
            row.appendChild(docCell);

            // Status
            const statusCell = document.createElement("td");
            statusCell.textContent = doc.status;
            row.appendChild(statusCell);

            // Actions
            const actionCell = document.createElement("td");
            if (doc.status === "Pending") {
                const verifyButton = document.createElement("button");
                verifyButton.textContent = "Verify";
                const rejectButton = document.createElement("button");
                verifyButton.onclick = () => handleAction(doc._id, "verify", row, verifyButton, rejectButton);
                rejectButton.textContent = "Reject";
                rejectButton.onclick = () => handleAction(doc._id, "reject", row, verifyButton, rejectButton);

                actionCell.appendChild(verifyButton);
                actionCell.appendChild(rejectButton);
            } else {
                actionCell.textContent = "No actions available";
            }
            row.appendChild(actionCell);

            tableBody.appendChild(row);

            // Revoke blob URL when the document is no longer needed
            row.addEventListener("remove", () => URL.revokeObjectURL(blobUrl));
        });
    } catch (err) {
        console.error("Error fetching documents:", err);
    }
});

async function handleAction(docId, action, row, verifyButton, rejectButton) {
    try {
        const url = `${apiBaseUrl()}/admin/${action}/${docId}`;
        const method = action === "verify" ? "POST" : "DELETE";

        // Disable buttons to prevent duplicate requests
        verifyButton.disabled = true;
        rejectButton.disabled = true;

        const response = await fetch(url, {
            method,
            headers: { Authorization: `Bearer ${localStorage.getItem("adminToken")}` },
        });
        const data = await response.json();

        if (response.ok) {
            alert(data.message);

            if (action === "verify") {
                row.children[2].textContent = "Verified";
                row.children[3].textContent = "No actions available";
            } else if (action === "reject") {
                row.remove();
            }
        } else {
            alert(data.error || `Failed to ${action} document.`);
        }
    } catch (err) {
        console.error(`Error during ${action} action:`, err);
    } finally {
        // Re-enable buttons
        verifyButton.disabled = false;
        rejectButton.disabled = false;
    }
}
