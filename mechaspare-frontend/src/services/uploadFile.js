// src/services/uploadFile.js
// Sends a file to /uploads/<kind>. Hosts may refuse requests over 4.5 MB, so
// larger files go in pieces, one after another; the last piece gets the answer.
import api from './apiService';

const PIECE = 3 * 1024 * 1024;

const send = (kind, blob, name, params) => {
  const form = new FormData();
  form.append('file', blob, name);
  return api.post(`/uploads/${kind}`, form, { params, timeout: 120_000, headers: { 'Content-Type': 'multipart/form-data' } });
};

export const uploadFile = async (kind, file) => {
  const name = file.name || 'file';
  if (file.size <= PIECE) return send(kind, file, name);
  const upload = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  const parts = Math.ceil(file.size / PIECE);
  let answer;
  for (let part = 0; part < parts; part += 1) {
    answer = await send(kind, file.slice(part * PIECE, (part + 1) * PIECE), name, { upload, part, parts });
  }
  return answer;
};
