import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import nunjucks from 'nunjucks';
import { JSDOM } from 'jsdom';
import { describe, it } from 'mocha';

const require = createRequire(import.meta.url);
const environment = nunjucks.configure([
  'src/ui/views',
  'node_modules/hmpo-components/components',
  'node_modules/govuk-frontend/dist',
], { autoescape: true });
require('hmpo-components/lib/globals').addGlobals(environment);
require('hmpo-components/lib/filters').addFilters(environment);
environment.addGlobal('protectedMessageEditorContext', (params) => (key) => {
  if (key === 'translate') return (translationKey) => translationKey === 'govuk.error' ? 'Error' : '';
  if (key === `values.${params.id}`) return params.value ?? '';
  if (key === `errors.${params.id}` && params.errorMessage) return { message: params.errorMessage };
});

describe('HMPO protected message editor template', () => {
  it('renders the HMPO textarea with its overlay, field name, value and accessible error', () => {
    const html = environment.renderString('{% from "components/protected-message-editor.njk" import protectedMessageEditor %}{{ protectedMessageEditor(params) }}', {
      params: { id: 'editor', name: 'message', value: 'Hello <JOHN>', label: 'Message', hint: 'Read only values', errorMessage: 'Check this', protectedRanges: [{ start: 6, end: 12 }], disabled: true },
    });
    const dom = new JSDOM(html);
    const { document } = dom.window;
    const textarea = document.querySelector('textarea');
    assert.equal(textarea.name, 'message');
    assert.equal(textarea.value, 'Hello <JOHN>');
    assert.equal(textarea.disabled, true);
    assert.equal(textarea.getAttribute('aria-describedby'), 'editor-hint editor-error');
    assert.ok(textarea.classList.contains('govuk-textarea--error'));
    assert.equal(document.querySelector('label').htmlFor, 'editor');
    assert.ok(textarea.closest('[data-protected-message-editor]').querySelector('[data-message-overlay]'));
    assert.equal(document.querySelector('john'), null);
    dom.window.close();
  });
});
