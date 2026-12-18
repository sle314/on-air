/** The data as JSON with "<" escaped, so names from the database can't close the script. */
export const scriptJson = (data: Record<string, unknown>) =>
  JSON.stringify(data).replace(/</g, "\\u003c");
