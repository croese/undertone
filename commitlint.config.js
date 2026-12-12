// Enforces Conventional Commits (feat:, fix:, docs:, ...). See docs/PLAN.md §10a.
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Long URLs and test output in commit bodies shouldn't fail the hook.
    'body-max-line-length': [0],
    'footer-max-line-length': [0],
  },
};
