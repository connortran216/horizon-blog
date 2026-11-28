/**
 * Every word on `/write`, in one place, so the owner can adjust wording after
 * seeing the preview without touching the layout. Uses "blog"/"writing", not
 * "post" (design-system copy rule).
 */
export const WRITE_COPY = {
  eyebrow: 'Write on Horizon',
  headline: 'A quiet place to write for the long run.',
  emphasis: 'long run.',
  lede: 'Horizon is built for people who write to think. Draft in a calm editor, publish when it is ready, and see who actually reads it.',
  sections: [
    {
      id: 'write-editor',
      heading: 'Write without the clutter',
      body: 'A distraction-free editor with Markdown, code blocks and diagrams. Group related blogs into a series so readers can follow a longer piece from the first part to the last.',
    },
    {
      id: 'write-analytics',
      heading: 'Know who reads you',
      body: 'Analytics show views for each blog, how far readers get, and where they came from, so you can see what landed without guessing.',
    },
    {
      id: 'write-agent',
      heading: 'Write with your own AI agent',
      body: 'Connect an AI agent you already use through the Horizon Writer MCP. It can draft and edit blogs on your account; you decide what gets published.',
    },
  ],
  /*
   * A request signal, not a technical guarantee. It is true in production only
   * because Cloudflare's managed robots.txt adds `Content-Signal: ... ai-train=no`
   * and disallows training crawlers; nothing in this repo (see `renderRobots` in
   * scripts/seo/feeds.mjs) emits it. If that Cloudflare setting is removed, this
   * line must go with it.
   */
  aiTraining:
    'Horizon asks AI training crawlers not to collect your blogs. This is a request crawlers can choose to respect, not a technical block.',
  actions: {
    signUp: 'Create an account',
    signIn: 'Sign in',
    start: 'Start writing',
  },
  seo: {
    title: 'Write on Horizon',
    description:
      'Write long-form blogs and series on Horizon, see who reads them, and draft with your own AI agent.',
  },
} as const
