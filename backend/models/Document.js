
import mongoose from "mongoose";

const documentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      default: "Untitled document",
      trim: true,
    },
    content: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({
        type: "doc",
        content: [{ type: "paragraph" }],
      }),
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    sharing: {
      enabled: {
        type: Boolean,
        default: false,
      },
      tokenHash: {
        type: String,
        default: null,
      },
    },
  },
  { timestamps: true }
);

const Document =
  mongoose.models.Document ||
  mongoose.model("Document", documentSchema);

export default Document;
