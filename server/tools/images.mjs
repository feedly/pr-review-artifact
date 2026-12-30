import { getImageDataUri, uploadImage } from "../github/images.mjs";
import { parseRepo } from "../local/config.mjs";

export const IMAGE_TOOLS = [
  {
    name: "get_image",
    description:
      "An image of a description or comment, as a data URI: a pasted file, a file of a repository, or one that GitHub proxies. Refuses any other address.",
    inputSchema: {
      type: "object",
      properties: { url: { type: "string" } },
      required: ["url"],
    },
    annotations: { readOnlyHint: true },
    handler: async ({ url }) => ({ data_uri: await getImageDataUri(url) }),
  },
  {
    name: "upload_image",
    description:
      "Upload an image to GitHub for a comment in a repository, and return its address. Nothing shows it until a comment does, and it can't be deleted.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string", description: "owner/name" },
        name: { type: "string", description: "The name of the file" },
        base64: { type: "string", description: "The image itself" },
      },
      required: ["repo", "name", "base64"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    handler: async ({ repo, name, base64 }) => {
      parseRepo(repo);
      return {
        url: await uploadImage(repo, name, Buffer.from(base64, "base64")),
      };
    },
  },
];
