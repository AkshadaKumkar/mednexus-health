/**
 * MedNexus Health — live product demo (Marathi narration).
 * Expects a running, freshly seeded MedNexus build. Override with DEMO_BASE_URL.
 */
import { fileURLToPath } from 'node:url';

const BASE = process.env.DEMO_BASE_URL || 'http://127.0.0.1:4100';
const PATIENT_PHOTO = fileURLToPath(new URL('./assets/patient-photo.png', import.meta.url));

async function demoLogin(page, clickLoc, role, homePath) {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  const demoBtn = page.getByRole('button', { name: role, exact: true });
  await demoBtn.waitFor({ state: 'visible', timeout: 20000 });
  await clickLoc(page, demoBtn, 140, `demo ${role}`);
  await clickLoc(page, page.getByRole('button', { name: 'Sign in' }), 120, 'sign in');
  await page.waitForURL(`**${homePath}`, { timeout: 20000 });
}

async function patientMe() {
  const login = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@mednexus.health', password: 'Patient@123' }),
  }).then((r) => r.json());
  return fetch(`${BASE}/api/patients/me`, {
    headers: { authorization: `Bearer ${login.token}` },
  }).then((r) => r.json());
}

export default {
  name: 'MedNexus Health — Demo',
  finalVideo: 'mednexus-demo.mp4',
  viewport: { width: 1920, height: 1080 },
  fps: 25,
  baseUrl: BASE,
  browser: { channel: 'chrome', headless: true },

  tts: {
    voice: 'mr-IN-AarohiNeural',
    rate: '-2%',
  },

  compose: { crf: 20, preset: 'medium', audioBitrate: '192k', sampleRate: 44100, padSeconds: 5 },

  scenes: [
    { id: 'm00', title: 'Intro', overlay: 'overlay/title.html' },

    {
      id: 'm01',
      title: 'Patient dashboard & repeated tests',
      async run({ page, at, clickLoc, moveMouse, ensureInView }) {
        await demoLogin(page, clickLoc, 'Patient', '/patient');
        await page.getByText('Hello, Rahul').waitFor({ timeout: 20000 });
        await page.getByText(/Possible repeated tests/i).first().waitFor({ timeout: 30000 });
        await at(4.8);
        await moveMouse(page, 900, 400);
        await at(13.2);
        await ensureInView(page, page.getByText(/Possible repeated tests/i).first());
        await at(19.6);
        await moveMouse(page, 940, 560);
      },
    },

    {
      id: 'm02',
      title: 'AI doctor recommendation & verified reviews',
      async run({ page, at, clickLoc, moveMouse, ensureInView }) {
        await demoLogin(page, clickLoc, 'Patient', '/patient');
        await at(4.0);
        await clickLoc(page, page.getByRole('link', { name: 'Care & Doctors' }), 160, 'care');
        await page.waitForURL('**/patient/care');
        await page.getByText('AI Doctor Recommendation').waitFor({ timeout: 20000 });
        await at(5.9);
        const input = page.getByPlaceholder(/Describe your problem/);
        await clickLoc(page, input, 120, 'symptom input');
        await input.pressSequentially('chest pain and high blood pressure', { delay: 28 });
        await at(7.9);
        await clickLoc(page, page.getByRole('button', { name: 'Find specialist' }), 140, 'find specialist');
        await page.getByText('Dr. Ananya Kulkarni').first().waitFor({ timeout: 25000 });
        await at(13.0);
        await moveMouse(page, 760, 470);
        await at(18.9);
        const ananya = page.locator('.card', { hasText: 'Ananya Kulkarni' }).first();
        await clickLoc(page, ananya.getByRole('button', { name: 'Reviews' }), 160, 'reviews');
        await page.getByText('Verified visit').first().waitFor({ timeout: 20000 });
        await at(26.9);
        await clickLoc(page, ananya.getByRole('button', { name: 'Reviews' }), 120, 'close reviews');
        await at(28.1);
        await ensureInView(page, page.getByText('Dr. Rohan Deshmukh').first());
        await at(29.6);
        await moveMouse(page, 760, 620);
      },
    },

    {
      id: 'm03',
      title: 'Profile photo & health card',
      async run({ page, at, clickLoc, moveMouse }) {
        await demoLogin(page, clickLoc, 'Patient', '/patient');
        await at(2.8);
        await clickLoc(page, page.getByRole('link', { name: 'Profile' }), 160, 'profile');
        await page.waitForURL('**/patient/profile');
        await page.getByText('Patient photo').waitFor({ timeout: 20000 });
        await at(4.2);
        await moveMouse(page, 560, 320);
        await page.locator('input[type=file]').setInputFiles(PATIENT_PHOTO);
        await page.locator('img[alt="Profile"]').waitFor({ timeout: 20000 });
        await at(6.4);
        await clickLoc(page, page.getByRole('button', { name: 'Save changes' }), 140, 'save profile');
        await page.getByText('Profile saved').waitFor({ timeout: 20000 });
        await at(9.3);
        await clickLoc(page, page.getByRole('link', { name: 'Health Card' }), 160, 'health card');
        await page.waitForURL('**/patient/card');
        await page.getByRole('button', { name: 'Download card' }).waitFor({ timeout: 20000 });
        await at(12.2);
        await moveMouse(page, 780, 420);
        await at(14.6);
        await clickLoc(page, page.getByRole('button', { name: 'Download card' }), 200, 'download card');
        await at(16.6);
        await moveMouse(page, 820, 460);
      },
    },

    {
      id: 'm04',
      title: 'Public emergency card',
      async run({ page, at, moveMouse, scrollAt }) {
        const me = await patientMe();
        await page.goto(`${BASE}/scan/${me.qr_token}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.getByText('Medical emergency information').waitFor({ timeout: 20000 });
        await at(4.4);
        await scrollAt(page, 960, 700, 260, 5);
        await at(7.6);
        await moveMouse(page, 900, 470);
        await at(11.8);
        await scrollAt(page, 960, 760, 300, 5);
        await at(14.0);
        await moveMouse(page, 980, 700);
      },
    },

    {
      id: 'm05',
      title: 'Doctor lookup, consent and record',
      async run({ page, at, clickLoc, moveMouse, ensureInView }) {
        const me = await patientMe();
        await demoLogin(page, clickLoc, 'Doctor', '/doctor');
        await at(2.6);
        await clickLoc(page, page.getByRole('link', { name: 'Scan / Find Patient' }).first(), 160, 'scan patient');
        await page.waitForURL('**/doctor/scan');
        await at(4.2);
        const idInput = page.getByPlaceholder('MNX-XXXX-XXXX-XXXX');
        await clickLoc(page, idInput, 120, 'health id input');
        await idInput.pressSequentially(me.health_id, { delay: 26 });
        await at(5.8);
        await clickLoc(page, page.getByRole('button', { name: 'Look up' }), 140, 'look up');
        await page.getByText('You have access').waitFor({ timeout: 25000 });
        await at(9.5);
        await clickLoc(page, page.getByRole('button', { name: 'Open patient record' }), 160, 'open record');
        await page.waitForURL(/\/doctor\/patients\/\d+/);
        await page.getByRole('button', { name: 'New visit' }).waitFor({ timeout: 25000 });
        await at(15.6);
        await ensureInView(page, page.getByText(/Possible repeated tests/i).first());
        await at(16.8);
        await moveMouse(page, 900, 620);
        await at(21.4);
        await clickLoc(page, page.getByRole('button', { name: 'Copilot' }), 160, 'copilot');
        await page.getByText('Clinical Copilot').waitFor({ timeout: 20000 });
      },
    },

    {
      id: 'm06',
      title: 'Audit ledger verification',
      async run({ page, at, clickLoc, moveMouse, scrollAt }) {
        await demoLogin(page, clickLoc, 'Network Admin', '/admin');
        await at(3.6);
        await clickLoc(page, page.getByRole('link', { name: 'Audit Ledger' }), 160, 'audit ledger');
        await page.waitForURL('**/admin/audit');
        await at(7.2);
        await clickLoc(page, page.getByRole('button', { name: 'Verify chain integrity' }), 160, 'verify chain');
        await page.getByText('Ledger verified').waitFor({ timeout: 25000 });
        await at(11.4);
        await scrollAt(page, 960, 760, 180, 4);
        await at(13.2);
        await moveMouse(page, 900, 640);
      },
    },

    { id: 'm07', title: 'Outro', overlay: 'overlay/outro.html' },
  ],
};
