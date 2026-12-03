import { authorizeDocumentAccess } from "../middleware/documentAuthz.js";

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
        io.to(previousRoom).emit("room-users", getRoomUsers(io, previousRoom));
      }

      socket.currentDocumentId = roomId;
      socket.join(roomId);

      socket.emit("document-joined", {
        documentId: roomId,
        permission,
        title: document.title,
        content: document.content,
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

  socket.on("disconnect", () => {
    const roomId = socket.currentDocumentId;
    if (roomId) {
      io.to(roomId).emit("room-users", getRoomUsers(io, roomId));
    }
  });
};

export default registerDocumentHandlers;