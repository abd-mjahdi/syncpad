const API_URL = import.meta.env.VITE_API_URL;

function fallbackFilename(title, format) {
  const cleaned = String(title || "Untitled")
    .replace(/[<>:"/\\|?*]/g, "")
    .trim()
    .slice(0, 80) || "Untitled";
  return `${cleaned}.${format}`;
}

function filenameFromDisposition(header, fallback) {
  if (!header) return fallback;
  const utfMatch = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utfMatch) return decodeURIComponent(utfMatch[1]);
  const match = header.match(/filename="([^"]+)"/i);
  return match ? match[1] : fallback;
}

export async function downloadDocumentExport({
  documentId,
  format,
  title,
  content,
  sharingToken,
}) {
  const token = localStorage.getItem("token");
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
  if (sharingToken) headers["x-sharing-token"] = sharingToken;

  const response = await fetch(`${API_URL}/documents/${documentId}/export`, {
    method: "POST",
    headers,
    body: JSON.stringify({ format, title, content }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const error = new Error(data.message || "Could not export document");
    error.status = response.status;
    throw error;
  }

  const blob = await response.blob();
  const filename = filenameFromDisposition(
    response.headers.get("Content-Disposition"),
    fallbackFilename(title, format)
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
