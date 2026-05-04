# kagi-ken-cli

A lightweight Node CLI wrapper around the [`kagi-ken` package](https://github.com/czottmann/kagi-ken), providing command-line access to Kagi.com services using Kagi session tokens:

- **Search**: Searches Kagi.com and returns structured JSON data matching Kagi's official search API schema
- **Image Search**: Searches Kagi Images via the HTML image results endpoint and returns structured JSON
- **Summarizer**: Uses Kagi's Summarizer to create summaries from URLs or text content

Unlike the official Kagi API which requires API access, this CLI uses your existing Kagi session to access search, image search, and summarization features. The CLI handles command-line parsing and authentication while the core `kagi-ken` package provides web search and summarization functionality.

_"Kagi-ken"_ is a portmanteau of _"Kagi"_ (the service) and _"token"_.

## Why?

The [Kagi API](https://help.kagi.com/kagi/api/overview.html) requires a separate API key, which are invite-only at the moment. If you already have a Kagi subscription and want to programmatically access Kagi's services from scripts or tools, this CLI provides an alternative by:

- Using your existing Kagi session token (no additional API costs)
- Parsing Kagi's HTML search results into structured JSON (matching official API format)
- Parsing Kagi's HTML image results into structured JSON
- Accessing Kagi's Summarizer for URL and text summarization
- Providing a unified CLI interface for these services


## Showcase

### Basic usage with token file

```bash
# Show help
kagi-ken-cli
kagi-ken-cli help

# Set your session token once
echo "$kagi_session_token" > ~/.kagi_session_token

# Search and get JSON results
kagi-ken-cli search "steve jobs"

# Search images and get JSON results
kagi-ken-cli image-search "steve jobs" --limit 5

# Summarize a URL (default: type=summary, language=EN)
kagi-ken-cli summarize --url "https://en.wikipedia.org/wiki/Steve_Jobs"

# Summarize text with custom options
kagi-ken-cli summarize --text "Long article content..." --type takeaway --language DE
```

### Usage with token flag

```bash
# Pass token directly for any command
kagi-ken-cli search "steve jobs" --token $kagi_session_token
kagi-ken-cli images "steve jobs" --token $kagi_session_token
kagi-ken-cli summarize --url "https://example.com" --token $kagi_session_token
```

### JSON output formats

#### Search Results
Results match the [Kagi Search API schema](https://help.kagi.com/kagi/api/search.html#objects) in a simplified form:

- **Search Results** (`t: 0`): Web search results with `url`, `title`, `snippet`
- **Related Searches** (`t: 1`): Suggested search terms in `list` array

```json
{
  "data": [
    {
      "t": 0,
      "url": "https://en.wikipedia.org/wiki/Steve_Jobs",
      "title": "Steve Jobs - Wikipedia",
      "snippet": "Steven Paul Jobs (February 24, 1955 – October 5, 2011) was an American businessman..."
    },
    {
      "t": 1,
      "list": ["steve jobs death", "steve jobs quotes", "steve jobs film"]
    }
  ]
}
```

#### Image Search Results
Image search results are parsed from Kagi's HTML image results page:

- **Image Results** (`t: 2`): Image results with `image_url`, `thumbnail_url`, source page `url`, `title`, `source`, and dimensions when available

```json
{
  "data": [
    {
      "t": 2,
      "image_url": "https://example.com/image.jpg",
      "thumbnail_url": "https://p.kagi.com/proxy/images?c=...",
      "url": "https://example.com/page",
      "title": "Example image",
      "source": "example.com",
      "width": 1200,
      "height": 800
    }
  ]
}
```

#### Summarizer Results
Results match the [Kagi Summarizer API schema](https://help.kagi.com/kagi/api/summarizer.html#objects) in a simplified form:

```json
{
  "data": {
    "output": "# Summary\n\nSteve Jobs was an American entrepreneur and inventor who co-founded Apple Inc..."
  }
}
```


## Authentication

Get your Kagi session token:

1. Visit [Kagi Settings](https://kagi.com/settings/user_details) in your browser
2. Copy the **Session Link**
3. Extract the `token` value from the link
4. Use that value as your session token: save to `~/.kagi_session_token`, alternatively use with the `--token` flag

> [!WARNING]
> **Security Note**: Keep your session token private. It provides access to your Kagi account.


## Installation

```bash
npm install -g github:czottmann/kagi-ken-cli
```

## Tips

Kagi's **search operators** work, of course: [Kagi Keyboard Shortcuts and Search Operators | Kagi's Docs](https://help.kagi.com/kagi/features/search-operators.html#search-operators-1).

Since you're basically using the web search, **this tool inherits the setting in your account**. For example you can:

- Block or promote websites (results personalization)
- Select to receive longer or shorter search snippets (under [Kagi Settings → Search](https://kagi.com/settings/search))

**For LLM or agent use,** the tool reads the token from `~/.kagi_session_token` by default, preventing token exposure in command lines or environment variables.


## Technical Details

- **Architecture**: ES Modules with command-based CLI structure using Commander.js wrapper around core kagi-ken package
- **Core Package**: `kagi-ken` package handles web search and summarizer requests; the CLI implements image search parsing locally until core support exists
- **Authentication**: Session token resolution handled by CLI, passed to core package functions or used as a Kagi session cookie for image search
- **Error Handling**: CLI handles command-line errors, core package handles network and parsing errors
- **Module System**: Native ES6 imports with `node:` prefix for built-in modules and named imports from kagi-ken

## Author

Carlo Zottmann, <carlo@zottmann.dev>, https://c.zottmann.dev, https://github.com/czottmann.

This project is neither affiliated with nor endorsed by Kagi. I'm just a very happy customer.

> [!TIP]
> I make Shortcuts-related macOS & iOS productivity apps like [Actions For Obsidian](https://actions.work/actions-for-obsidian), [Browser Actions](https://actions.work/browser-actions) (which adds Shortcuts support for several major browsers), and [BarCuts](https://actions.work/barcuts) (a surprisingly useful contextual Shortcuts launcher). Check them out!


## Related Projects

- [czottmann/kagi-ken](https://github.com/czottmann/kagi-ken) - Unofficial session token-based Kagi client, Node
- [czottmann/kagi-ken-mcp](https://github.com/czottmann/kagi-ken-mcp) - Unofficial session token-based Kagi MCP server, Node

