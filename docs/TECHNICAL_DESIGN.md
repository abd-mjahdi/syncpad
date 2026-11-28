Approximate Architecture:

Frontend: React + Vite
Backend: Node.js + Express
Database: MongoDB + Mongoose
Real-time communication: Socket.IO

REST API:

POST /api/documents — Create a document.

GET /api/documents/:id — Retrieve a document.

PATCH /api/documents/:id — Update document information.

Real-Time Communication:

Socket.IO will manage document-specific rooms.

Main events:

- join-document: Join a document room.
- document-operation: Send an editing operation.
- operation-received: Receive an operation from another user.
- user-joined: Notify participants when someone joins.
- user-left: Notify participants when someone disconnects.
- cursor-update: Synchronize cursor positions.

Synchronization Strategy:

The application will use operation-based synchronization instead of sending the entire document after every change.

Supported operations:

- Insert: Insert text at a specified position.
- Delete: Delete text at a specified position.

The server will process and broadcast operations to connected clients.

Operational Transformation (OT) will be used as the intended conflict-resolution approach for simultaneous edits.

Persistence:

MongoDB will store the latest document state.

The backend will persist processed changes to ensure documents remain available after refreshing or reconnecting.

Project Structure:

Frontend:
- components: Editor, toolbar and user presence.
- pages: Home and document editor.
- services: REST API communication.
- socket: Socket.IO client configuration.
- hooks: Reusable React logic.

Backend:
- models: Mongoose schemas.
- routes: REST API routes.
- controllers: HTTP request handling.
- services: Document and synchronization logic.
- sockets: Socket.IO event handling.
- middleware: Validation and error handling.

Development Constraints:

- Keep the architecture simple and modular.
- No AI agents or autonomous coding tools.
- Prioritize synchronization correctness over additional features.
- Test with multiple clients and simultaneous editing.
- Initial deployment and demonstration will use a local network (LAN).