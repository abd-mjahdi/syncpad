import Document from "../models/Document.js";
import { verifySharingToken } from "../utils/sharingToken.js";

// reusable by REST and Socket.IO
export const authorizeDocumentAccess = async ({
  documentId,
  userId,
  sharingToken,
}) => {
  const document = await Document.findById(documentId);

  if (!document) {
    throw {
      status: 404,
      message: "Document not found",
    };
  }

  // Owners always have full access
  if (document.owner.toString() === userId.toString()) {
    return {
      document,
      permission: "owner",
    };
  }

  // Non-owners need an active sharing link and valid token
  if (
    !document.sharing?.enabled ||
    !verifySharingToken(
      sharingToken,
      document.sharing.tokenHash
    )
  ) {
    throw {
      status: 403,
      message: "You do not have access to this document",
    };
  }

  return {
    document,
    permission: "editor",
  };
};

// Express middleware for REST endpoints
const authorizeDocument = async (req, res, next) => {
  try {
    const { document, permission } =
      await authorizeDocumentAccess({
        documentId: req.params.id,
        userId: req.user.userId,
        sharingToken: req.headers["x-sharing-token"],
      });

    req.document = document;
    req.documentPermission = permission;

    next();
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Document authorization failed",
    });
  }
};

export default authorizeDocument;