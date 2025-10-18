# Raindrop.io Tag Manager

A simple web application to manage tags with single URLs in your Raindrop.io account.

## Features

- Fetch all bookmarks from your Raindrop.io account
- **Identify tags that have only one URL associated with them**
- Display results in a sortable data table
- Delete tags from bookmarks directly from the interface
- Secure API key storage in browser's local storage

## Setup

1. Get your Raindrop.io API test token:
   - Go to https://app.raindrop.io/settings/integrations
   - Scroll down to "For Developers"
   - Click "Create new app" or use an existing one
   - Copy your "Test token"

2. Open `index.html` in your web browser

3. Enter your API test token in the input field and click "Save Key"

4. Click "Fetch Tags" to load your bookmarks and analyze tags

## How It Works

The application:
1. Fetches all bookmarks from your Raindrop.io account (collection 0 = all bookmarks)
2. Analyzes all tags across your bookmarks
3. Identifies tags that appear on only one bookmark
4. Displays these tags with their associated URL in a table
5. Allows you to remove these tags from bookmarks

## API Reference

This app uses the Raindrop.io REST API v1:
- Documentation: https://developer.raindrop.io/

## Privacy

- Your API key is stored locally in your browser's localStorage
- No data is sent to any third-party servers
- All API calls are made directly to Raindrop.io

## Browser Compatibility

Works in all modern browsers that support:
- ES6+ JavaScript
- Fetch API
- LocalStorage
- CSS Grid/Flexbox
