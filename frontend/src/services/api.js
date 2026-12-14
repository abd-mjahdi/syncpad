import { getApiUrl } from "./apiBase";

const api = async (endpoint, options = {}) => {
  const response = await fetch(`${getApiUrl()}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || "Something went wrong");
    error.status = response.status;
    console.log(response);
    throw error;
  }

  return data;
};

export default api;
