import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageSEO } from './seo.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('Terms & Conditions SEO metadata matches requirements', () => {
  const seo = pageSEO({
    title: 'Terms & Conditions',
    description: 'Read the Terms & Conditions governing the use of Bylot, a hyperlocal marketplace connecting buyers and sellers.',
    path: '/terms'
  });

  assert.equal(seo.title, 'Terms & Conditions | Bylot');
  assert.equal(seo.description, 'Read the Terms & Conditions governing the use of Bylot, a hyperlocal marketplace connecting buyers and sellers.');
  assert.equal(seo.canonical, 'https://bylot.in/terms');
  assert.equal(seo.noindex, false);
});

test('Terms.jsx content contains all 14 required sections and acceptance copy', () => {
  const termsPath = path.resolve(__dirname, '../pages/Terms.jsx');
  assert.ok(fs.existsSync(termsPath), 'Terms.jsx must exist');
  const content = fs.readFileSync(termsPath, 'utf8');

  assert.ok(content.includes('Terms and Conditions'));
  assert.ok(content.includes('https://bylot.in'));

  const requiredSections = [
    '1. Introduction',
    '2. User Accounts',
    '3. Seller Responsibilities',
    '4. Buyer Responsibilities',
    '5. BYLOT Services and Limitation of Liability',
    '6. Payments and Delivery',
    '7. Prohibited Activities',
    '8. Privacy and Data Protection',
    '9. Account Suspension and Termination',
    '10. Intellectual Property',
    '11. Third-Party Services',
    '12. Changes to Terms and Conditions',
    '13. Governing Law and Jurisdiction',
    '14. Contact Information',
    'Acceptance of Terms'
  ];

  for (const section of requiredSections) {
    assert.ok(content.includes(section), `Terms.jsx must include section "${section}"`);
  }

  assert.ok(content.includes('BYLOT is a digital platform that connects local sellers and customers.'));
  assert.ok(content.includes('Users must be at least 18 years old to create an account independently.'));
  assert.ok(content.includes('BYLOT does not currently provide payment processing or delivery services.'));
  assert.ok(content.includes('<Link to="/privacy"'));
  assert.ok(content.includes('These Terms and Conditions are governed by the laws of India.'));
  assert.ok(content.includes('Discover Nearby Products. Enjoy Better Discounts!'));
});

test('Footer.jsx includes links to /terms and /feedback', () => {
  const footerPath = path.resolve(__dirname, '../components/Footer.jsx');
  assert.ok(fs.existsSync(footerPath), 'Footer.jsx must exist');
  const content = fs.readFileSync(footerPath, 'utf8');

  assert.ok(
    content.includes('<Link to="/terms"') || content.includes('<Link to=\'/terms\''),
    'Footer must contain link to /terms'
  );
  assert.ok(
    content.includes('Terms &amp; Conditions') || content.includes('Terms & Conditions'),
    'Footer link label must be Terms & Conditions'
  );
  assert.ok(
    content.includes('<Link to="/feedback"') || content.includes('<Link to=\'/feedback\''),
    'Footer must contain link to /feedback'
  );
});

test('App.jsx configures /terms and /feedback routes', () => {
  const appPath = path.resolve(__dirname, '../App.jsx');
  assert.ok(fs.existsSync(appPath), 'App.jsx must exist');
  const content = fs.readFileSync(appPath, 'utf8');

  assert.ok(content.includes('path="/terms"'), 'App.jsx must configure path="/terms"');
  assert.ok(content.includes('import(\'./pages/Terms\')') || content.includes('import("./pages/Terms")'), 'App.jsx must import Terms page');
  assert.ok(content.includes('path="/feedback"'), 'App.jsx must configure path="/feedback"');
  assert.ok(content.includes('import(\'./pages/Feedback\')') || content.includes('import("./pages/Feedback")'), 'App.jsx must import Feedback page');
});

test('Production app.js recognizes /terms as a valid static route', () => {
  const appJsPath = path.resolve(__dirname, '../../../backend/app.js');
  const seoRendererPath = path.resolve(__dirname, '../../../backend/services/seoRenderer.js');
  const appJsContent = fs.readFileSync(appJsPath, 'utf8');
  const seoContent = fs.readFileSync(seoRendererPath, 'utf8');

  assert.ok(seoContent.includes('"/terms"'), 'seoRenderer.js VALID_STATIC_PAGES must include "/terms"');
  assert.ok(seoContent.includes('"/feedback"'), 'seoRenderer.js VALID_STATIC_PAGES must include "/feedback"');
  assert.ok(appJsContent.includes('validateAndGetPageSeo'), 'backend app.js must delegate route validation to seoRenderer');
});
