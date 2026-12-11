import Document from "../models/Document.js";
import { generateSharingToken, hashSharingToken } from "../utils/sharingToken.js";
import {
  EMPTY_TIPTAP_DOC,
  normalizeTiptapContent,
} from "../utils/tiptapContent.js";

export const createDocument = async (userId, title) => {
  const document = await Document.create({
    title: title || undefined,
    content: structuredClone(EMPTY_TIPTAP_DOC),
    owner: userId,
  });

  return document;
};

export const getUserDocuments = async (userId) => {
  const documents = await Document.find({ owner: userId })
    .sort({ updatedAt: -1 });

  return documents;
};

export const updateDocument = async (document, permission, updateData = {}) => {
  if (permission !== "owner" && permission !== "editor") {
    throw { status: 403, message: "You do not have permission to update this document" };
  }

  const { title, content } = updateData || {};

  if (title !== undefined) {
    document.title = String(title).trim() || "Untitled document";
  }
  if (content !== undefined) {
    document.content = normalizeTiptapContent(content);
    document.markModified("content");
  }

  await document.save();

  return document;
};

export const deleteDocument = async (document, permission) => {
  if (permission !== "owner") {
    throw { status: 403, message: "Only the document owner can delete this document" };
  }

  await document.deleteOne();

  return document;
};

export const enableDocumentSharing = async (document, permission) => {
  if (permission !== "owner") {
    throw { status: 403, message: "Only the document owner can manage sharing settings" };
  }

  const rawToken = generateSharingToken();
  const tokenHash = hashSharingToken(rawToken);

  document.sharing = {
    enabled: true,
    tokenHash,
  };

  await document.save();

  const baseUrl = process.env.FRONTEND_URL || "http://localhost:3000";

  return {
    enabled: true,
    sharingToken: rawToken,
    shareLink: `${baseUrl}/documents/${document._id}?token=${rawToken}`,
  };
};

export const revokeDocumentSharing = async (document, permission) => {
  if (permission !== "owner") {
    throw { status: 403, message: "Only the document owner can manage sharing settings" };
  }

  document.sharing = {
    enabled: false,
    tokenHash: null,
  };

  await document.save();

  return {
    enabled: false,
    message: "Sharing revoked",
  };
};