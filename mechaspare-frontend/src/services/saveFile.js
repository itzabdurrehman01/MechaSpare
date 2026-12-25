// src/services/saveFile.js
// Download a file that needs sign-in (a CSV for Excel).
import api from './apiService';

export const saveFile = async (path, params, name) => {
  const res = await api.get(path, { params, responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};
