import { z } from 'zod';
import { AgentTool } from './interfaces';
import { chromium } from 'playwright-core';

// We use playwright-core and try to connect to the system's Chrome to avoid heavy downloads in MVP
const getBrowser = async () => {
  return await chromium.launch({
    channel: 'chrome', // Use existing system Chrome
    headless: true,
  });
};

export const BrowserScreenshotTool: AgentTool = {
  name: 'browser_screenshot',
  description: 'Navigates to a URL and takes a full-page screenshot. Returns a base64 encoded image string.',
  schema: z.object({
    url: z.string().describe('The URL to navigate to (e.g. http://localhost:3000)'),
  }),
  execute: async ({ url }) => {
    let browser;
    try {
      browser = await getBrowser();
      const page = await browser.newPage();
      await page.goto(url, { waitUntil: 'networkidle' });
      const screenshotBuffer = await page.screenshot({ fullPage: true });
      return { success: true, base64: screenshotBuffer.toString('base64') };
    } catch (error: any) {
      return { success: false, error: error.message };
    } finally {
      if (browser) await browser.close();
    }
  },
};

export const ExtractDOMTool: AgentTool = {
  name: 'extract_dom',
  description: 'Navigates to a URL and extracts the textual content of the body, useful for verifying UI text without vision models.',
  schema: z.object({
    url: z.string().describe('The URL to navigate to'),
  }),
  execute: async ({ url }) => {
    let browser;
    try {
      browser = await getBrowser();
      const page = await browser.newPage();
      await page.goto(url, { waitUntil: 'networkidle' });
      
      // Extract innerText of the body which is a lightweight way to get text content
      const textContent = await page.evaluate(() => document.body.innerText);
      return { success: true, content: textContent };
    } catch (error: any) {
      return { success: false, error: error.message };
    } finally {
      if (browser) await browser.close();
    }
  },
};
