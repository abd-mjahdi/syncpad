const API_URL = import.meta.env.VITE_API_URL;

export async function importDocumentDocx({ documentId, file, sharingToken }) {
  const token = localStorage.getItem("token");
  const headers = {
    Authorization: `Bearer ${token}`,
  };
  if (sharingToken) headers["x-sharing-token"] = sharingToken;

  const body = new FormData();
  body.append("file", file);

  const response = await fetch(`${API_URL}/documents/${documentId}/import`, {
    method: "POST",
    headers,
    body,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || "Could not import document");
    error.status = response.status;
    throw error;
  }

  return data;
}
