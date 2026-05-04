/**
 * @fileoverview Image search command implementation for kagi-ken-cli
 */

import { Command } from "commander";
import * as cheerio from "cheerio";
import { resolveToken } from "../utils/auth.js";
import { AUTHENTICATION_HELP } from "../utils/help-text.js";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";

const IMAGE_ENDPOINTS = [
  "https://kagi.com/html/images",
  "https://kagi.com/html/image",
];

/**
 * Performs an image search on Kagi.com and returns structured results.
 *
 * @param {string} query - Search query
 * @param {string} token - Kagi session token
 * @param {number} [limit=10] - Maximum number of image results to return
 * @returns {Promise<Object>} Object containing data array with image results
 */
async function imageSearch(query, token, limit = 10) {
  if (!query || typeof query !== "string") {
    throw new Error("Search query is required and must be a string");
  }

  if (!token || typeof token !== "string") {
    throw new Error("Session token is required and must be a string");
  }

  if (
    limit !== undefined &&
    (typeof limit !== "number" || limit < 1 || !Number.isInteger(limit))
  ) {
    throw new Error("Limit must be a positive integer");
  }

  const errors = [];

  for (const endpoint of IMAGE_ENDPOINTS) {
    const url = new URL(endpoint);
    url.searchParams.set("q", query);

    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": USER_AGENT,
          "Cookie": `kagi_session=${token}`,
        },
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new Error("Invalid or expired session token");
        }
        errors.push(`${endpoint}: HTTP ${response.status} ${response.statusText}`);
        continue;
      }

      const html = await response.text();
      const results = parseImageResults(html, limit);
      return { data: results };
    } catch (error) {
      if (error.code === "ENOTFOUND" || error.code === "ECONNREFUSED") {
        throw new Error("Network error: Unable to connect to Kagi");
      }
      if (error.message === "Invalid or expired session token") {
        throw error;
      }
      errors.push(`${endpoint}: ${error.message}`);
    }
  }

  throw new Error(
    `Unable to fetch image search results (${errors.join("; ")})`,
  );
}

/**
 * Parses Kagi image search HTML into structured result objects.
 *
 * @param {string} html - HTML content from Kagi image search page
 * @param {number} limit - Maximum number of image results to return
 * @returns {Array<Object>} Image result objects
 */
function parseImageResults(html, limit) {
  const $ = cheerio.load(html);
  const results = [];

  try {
    const selectors = [
      "._0_image_item",
      ".item[data-content_url]",
      ".item[data-host_url][data-title]",
      "[data-content-url]",
      "[data-image-url]",
    ];

    $(selectors.join(", ")).each((_, element) => {
      if (results.length >= limit) return false;

      const result = extractImageResult($, element);
      if (result) {
        results.push(result);
      }
    });

    if (results.length === 0) {
      $("img").each((_, element) => {
        if (results.length >= limit) return false;

        const result = extractImageResultFromImg($, element);
        if (result) {
          results.push(result);
        }
      });
    }

    return results;
  } catch (error) {
    throw new Error(
      "Failed to parse image search results - unexpected HTML structure",
    );
  }
}

/**
 * Extracts a single image result from a Kagi image item element.
 *
 * @param {CheerioAPI} $ - Cheerio instance
 * @param {CheerioElement} element - Image result element
 * @returns {Object|null} Parsed image result or null if invalid
 */
function extractImageResult($, element) {
  try {
    const $element = $(element);
    const img = $element.find("img._0_img_src, img").first();
    const imageLink = $element.find("a._0_img_link_el, a").first();
    const sourceLink = $element.find(".imageInfo .t a, a._ext_ub_u").first();

    const imageUrl = firstNonEmpty(
      $element.attr("data-content_url"),
      $element.attr("data-content-url"),
      $element.attr("data-image_url"),
      $element.attr("data-image-url"),
      $element.attr("data-src"),
      imageLink.attr("href"),
      img.attr("data-content_url"),
      img.attr("data-src"),
      img.attr("src"),
    );

    const thumbnailUrl = firstNonEmpty(
      img.attr("src"),
      img.attr("data-src"),
      img.attr("data-lazy-src"),
      imageLink.attr("href"),
    );

    const url = firstNonEmpty(
      $element.attr("data-host_url"),
      $element.attr("data-host-url"),
      $element.attr("data-url"),
      sourceLink.attr("href"),
    );

    const title = firstNonEmpty(
      $element.attr("data-title"),
      img.attr("alt"),
      sourceLink.attr("title"),
      $element.find("._ext_ub_t").first().text(),
      sourceLink.text(),
    );

    const source = firstNonEmpty(
      $element.attr("data-host"),
      sourceLink.text(),
      hostFromUrl(url),
    );

    if (!imageUrl && !thumbnailUrl) {
      return null;
    }

    return compactObject({
      t: 2,
      image_url: imageUrl || thumbnailUrl,
      thumbnail_url: thumbnailUrl || imageUrl,
      url,
      title: title || "",
      source: source || "",
      width: parseNumber($element.attr("data-width") || img.attr("width")),
      height: parseNumber($element.attr("data-height") || img.attr("height")),
    });
  } catch (error) {
    return null;
  }
}

/**
 * Fallback extractor for generic img elements if Kagi changes wrappers.
 *
 * @param {CheerioAPI} $ - Cheerio instance
 * @param {CheerioElement} element - Image element
 * @returns {Object|null} Parsed image result or null if invalid
 */
function extractImageResultFromImg($, element) {
  try {
    const $img = $(element);
    const src = firstNonEmpty(
      $img.attr("data-content_url"),
      $img.attr("data-src"),
      $img.attr("data-lazy-src"),
      $img.attr("src"),
    );

    if (!src || src.startsWith("data:")) {
      return null;
    }

    const link = $img.closest("a");
    const item = $img.closest("[data-host_url], [data-host-url], [data-title]");
    const url = firstNonEmpty(
      item.attr("data-host_url"),
      item.attr("data-host-url"),
      link.attr("href"),
    );
    const title = firstNonEmpty(
      item.attr("data-title"),
      $img.attr("alt"),
      link.attr("title"),
    );

    return compactObject({
      t: 2,
      image_url: src,
      thumbnail_url: src,
      url,
      title: title || "",
      source: firstNonEmpty(item.attr("data-host"), hostFromUrl(url), ""),
      width: parseNumber(item.attr("data-width") || $img.attr("width")),
      height: parseNumber(item.attr("data-height") || $img.attr("height")),
    });
  } catch (error) {
    return null;
  }
}

function firstNonEmpty(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
}

function hostFromUrl(url) {
  if (!url) return undefined;
  try {
    return new URL(url).hostname;
  } catch (error) {
    return undefined;
  }
}

function parseNumber(value) {
  if (!value) return undefined;
  const number = parseInt(value, 10);
  return Number.isNaN(number) ? undefined : number;
}

function compactObject(object) {
  return Object.fromEntries(
    Object.entries(object).filter(([, value]) => value !== undefined),
  );
}

/**
 * Creates and configures the image-search command.
 *
 * @returns {Command} Configured image-search command
 */
function createImageSearchCommand() {
  const imageSearchCommand = new Command("image-search");

  imageSearchCommand
    .aliases(["images", "image"])
    .description("Search Kagi Images and return structured JSON results")
    .argument("<query>", "Image search query to execute")
    .option("--token <token>", "Kagi session token for authentication")
    .option(
      "--limit <number>",
      "Maximum number of image results to return (default: 10)",
      "10",
    )
    .addHelpText(
      "after",
      `
Examples:
  $ kagi-ken-cli image-search "steve jobs" --token a1b2c3d4e5f6g7h8i9j0
  $ kagi-ken-cli images "search query"
  $ kagi-ken-cli image "javascript logo" --limit 5

${AUTHENTICATION_HELP}
      `,
    )
    .action(async (query, options) => {
      try {
        const token = resolveToken(options.token);
        const limit = parseInt(options.limit, 10);
        if (isNaN(limit) || limit < 1) {
          throw new Error("Limit must be a positive integer");
        }
        const results = await imageSearch(query, token, limit);
        console.log(JSON.stringify(results, null, 2));
      } catch (error) {
        console.error(JSON.stringify({ error: error.message }, null, 2));
        process.exit(1);
      }
    });

  return imageSearchCommand;
}

export { createImageSearchCommand, imageSearch, parseImageResults };
