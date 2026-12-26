// Manifold — static asset worker for Sites hosting.
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
