export const token = () => localStorage.getItem("gymbuddy_token");
export async function api(path, opt = {}) {
  const headers = { "Content-Type": "application/json", ...(opt.headers || {}) };
  if (token()) headers.Authorization = `Bearer ${token()}`;
  const r = await fetch(`/api${path}`, { ...opt, headers });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.message || "Request failed.");
  return data;
}
