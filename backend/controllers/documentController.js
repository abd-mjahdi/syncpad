import * as documentService from "../services/documentService.js";

export const createDocument = async (req, res) => {
  try {
    const { title } = req.body;

    const document = await documentService.createDocument(
      req.user.userId,
      title
    );

    return res.status(201).json(document);
  } catch (error) {
    return res.status(500).json({
      message: "Could not create document",
    });
  }
};

export const getUserDocuments = async (req, res) => {
  try {
    const documents = await documentService.getUserDocuments(
      req.user.userId
    );

    return res.status(200).json(documents);
  } catch (error) {
    return res.status(500).json({
      message: "Could not retrieve documents",
    });
  }
};

export const getDocumentById = async (req, res) => {
  try {
    const document = await documentService.getDocumentById(
      req.params.id,
      req.user.userId
    );

    return res.status(200).json(document);

  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Could not retrieve document",
    });
  }
};

export const updateDocument = async (req, res) => {
  try {
    const document = await documentService.updateDocument(
      req.params.id,
      req.user.userId,
      req.body
    );

    return res.status(200).json(document);
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Could not update document",
    });
  }
};

export const deleteDocument = async (req, res) => {
  try {
    await documentService.deleteDocument(
      req.params.id,
      req.user.userId
    );

    return res.status(200).json({
      message: "Document deleted",
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Could not delete document",
    });
  }
};