export async function api(path, { method = 'GET', body, headers = {}, signal } = {}) {
  const options = {
    method,
    headers: { Accept: 'application/json', ...headers },
    credentials: 'same-origin',
    signal
  };

  if (body instanceof FormData) {
    options.body = body;
  } else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(path, options);
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error('নেটওয়ার্ক সংযোগ পাওয়া যাচ্ছে না। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।');
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message = data?.error || 'কিছু একটা সমস্যা হয়েছে। একটু পর আবার চেষ্টা করুন।';
    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}
