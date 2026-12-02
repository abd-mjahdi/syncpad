import { authorizeDocumentAccess } from "../middleware/authorizeDocument.js";

const registerDocumentHandlers = (io, socket) => {
  socket.on("join-document", async ({ documentId, sharingToken }) => {
    try {
      const { document, permission } = await authorizeDocumentAccess({
        documentId,
        userId: socket.userId,
        sharingToken,
      });

      socket.join(documentId.toString());

      socket.emit("document-joined", {
        documentId: document._id.toString(),
        permission,
        title: document.title,
        content: document.content,
      });

    } catch (error) {
      socket.emit("document-join-error", {
        message: error.message || "Could not join document",
      });
    }
  });
};

export default registerDocumentHandlers;