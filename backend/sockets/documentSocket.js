import { authorizeDocumentAccess } from "../middleware/documentAuthz.js";
import { saveDocumentTitle } from "../services/documentService.js";
import {
  bindSocket,
  canEdit,
  handleYjsMessage,
  replaceDocumentContent,
  unbindSocket,
} from "../collab/session.js";

function getRoomUsers(io, roomId) {
  const socketIds = io.sockets.adapter.rooms.get(roomId);
  if (!socketIds) return [];

  const usersById = new Map();
  for (const socketId of socketIds) {
    const client = io.sockets.sockets.get(socketId);
    if (client?.userId) {
      usersById.set(client.userId.toString(), {
        userId: client.userId.toString(),
        username: client.username || "User",
      });
    }
  }

  return Array.from(usersById.values());
}

const registerDocumentHandlers = (io, socket) => {
  socket.on("join-document", async ({ documentId, sharingToken }) => {
    try {
      const { document, permission } = await authorizeDocumentAccess({
        documentId,
        userId: socket.userId,
        sharingToken,
      });

      const roomId = document._id.toString();

      if (socket.currentDocumentId && socket.currentDocumentId !== roomId) {
        const previousRoom = socket.currentDocumentId;
        socket.leave(previousRoom);
        await unbindSocket(socket);
        io.to(previousRoom).emit("room-users", getRoomUsers(io, previousRoom));
      }

      socket.documentPermission = permission;
      socket.currentSharingToken = sharingToken;
      await bindSocket(socket, roomId);
      socket.join(roomId);

      socket.emit("document-joined", {
        documentId: roomId,
        permission,
        title: document.title,
        updatedAt: document.updatedAt,
        sharingEnabled: Boolean(document.sharing?.enabled),
      });

      io.to(roomId).emit("room-users", getRoomUsers(io, roomId));
    } catch (error) {
      socket.emit("document-join-error", {
        message: error.message || "Could not join document",
      });
    }
  });

  socket.on("yjs-message", (data) => {
    handleYjsMessage(socket, data);
  });

  socket.on("update-title", async ({ documentId, title } = {}, ack) => {
    const reply = (payload) => {
      if (typeof ack === "function") ack(payload);
    };

    try {
      const roomId = socket.currentDocumentId;
      if (!roomId || (documentId && documentId !== roomId) || !canEdit(socket)) {
        reply({ ok: false, message: "You do not have permission to update this document" });
        return;
      }

      const savedTitle = await saveDocumentTitle(roomId, title);
      socket.to(roomId).emit("title-updated", {
        documentId: roomId,
        title: savedTitle,
      });
      reply({ ok: true, title: savedTitle });
    } catch (error) {
      const message = error.message || "Could not update document";
      reply({ ok: false, message });
      socket.emit("document-update-error", { message });
    }
  });

  socket.on("replace-document", async ({ documentId, content, title } = {}, ack) => {
    const reply = (payload) => {
      if (typeof ack === "function") ack(payload);
    };

    try {
      const roomId = socket.currentDocumentId;
      if (!roomId || (documentId && documentId !== roomId) || !canEdit(socket)) {
        reply({ ok: false, message: "You do not have permission to update this document" });
        return;
      }

      await replaceDocumentContent(roomId, content);
      let savedTitle;
      if (title !== undefined) {
        savedTitle = await saveDocumentTitle(roomId, title);
        io.to(roomId).emit("title-updated", {
          documentId: roomId,
          title: savedTitle,
        });
      }
      reply({ ok: true, title: savedTitle });
    } catch (error) {
      const message = error.message || "Could not update document";
      reply({ ok: false, message });
      socket.emit("document-update-error", { message });
    }
  });

  socket.on("disconnect", () => {
    const roomId = socket.currentDocumentId;
    if (roomId) {
      io.to(roomId).emit("room-users", getRoomUsers(io, roomId));
    }
    unbindSocket(socket).catch((error) => {
      console.error("Could not leave collaborative document", error);
    });
  });
};

export default registerDocumentHandlers;