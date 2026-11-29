import Document from "../models/Document.js";

export const createDocument = async (userId, title) => {
  const document = await Document.create({
    title: title || undefined,
    content: "",
    owner: userId,
  });

  return document;
};

export const getUserDocuments = async (userId) => {
  const documents = await Document.find({ owner: userId })
    .sort({ updatedAt: -1 });

  return documents;
};

export const getDocumentById = async (documentId, userId) => {
  const document = await Document.findOne({
    _id: documentId,
    owner: userId,
  });

  if (!document) {
    throw { status: 404, message: "Document not found" };
  }

  return document;
};

export const updateDocument = async (documentId, userId, updateData) => {
  const allowedUpdates = {};
  if (updateData.title !== undefined) allowedUpdates.title = updateData.title.trim() || "Untitled document";
  if (updateData.content !== undefined) allowedUpdates.content = updateData.content;

  const document = await Document.findOneAndUpdate(
    { _id: documentId, owner: userId },
    { $set: allowedUpdates },
    { new: true, runValidators: true }
  );

  if (!document) {
    throw { status: 404, message: "Document not found" };
  }

  return document;
};

export const deleteDocument = async (documentId, userId) => {
  const document = await Document.findOneAndDelete({
    _id: documentId,
    owner: userId,
  });

  if (!document) {
    throw { status: 404, message: "Document not found" };
  }

  return document;
};