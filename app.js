// Raindrop.io Manager App
const API_BASE_URL = 'https://api.raindrop.io/rest/v1';

class RaindropManager {
    constructor() {
        this.apiKey = localStorage.getItem('raindrop_api_key') || '';
        this.bookmarks = [];
        this.tagsWithSingleUrl = [];
        this.allSingleTags = []; // All tags with count = 1
        this.processedIndex = 0; // Track how many we've processed
        this.currentPage = 0;
        this.tagsPerPage = 10;
        this.batchSize = 10; // How many to fetch at a time
        this.cacheExpiry = 5 * 60 * 1000; // 5 minutes cache
        
        this.initializeElements();
        this.attachEventListeners();
        this.loadSavedKey();
    }

    initializeElements() {
        this.apiKeyInput = document.getElementById('apiKey');
        this.saveKeyBtn = document.getElementById('saveKey');
        this.fetchBtn = document.getElementById('fetchBtn');
        this.testUrlsBtn = document.getElementById('testUrlsBtn');
        this.loadMoreBtn = document.getElementById('loadMoreBtn');
        this.prevPageBtn = document.getElementById('prevPageBtn');
        this.nextPageBtn = document.getElementById('nextPageBtn');
        this.pageInfo = document.getElementById('pageInfo');
        this.clearCacheBtn = document.getElementById('clearCacheBtn');
        this.tableBody = document.getElementById('tableBody');
        this.loadingStatus = document.getElementById('loadingStatus');
        this.keyStatus = document.getElementById('keyStatus');
        this.countSpan = document.getElementById('count');
        this.totalSpan = document.getElementById('total');
    }

    attachEventListeners() {
        this.saveKeyBtn.addEventListener('click', () => this.saveApiKey());
        this.fetchBtn.addEventListener('click', () => this.fetchData());
        this.testUrlsBtn.addEventListener('click', () => this.testAllUrls());
        this.loadMoreBtn.addEventListener('click', () => this.loadMoreTags());
        this.prevPageBtn.addEventListener('click', () => this.changePage(-1));
        this.nextPageBtn.addEventListener('click', () => this.changePage(1));
        this.clearCacheBtn.addEventListener('click', () => this.handleClearCache());
    }

    handleClearCache() {
        if (confirm('Clear all cached data? You will need to fetch data again.')) {
            this.clearCache();
            this.tagsWithSingleUrl = [];
            this.allSingleTags = [];
            this.processedIndex = 0;
            this.currentPage = 0;
            this.tableBody.innerHTML = '<tr><td colspan="5" class="empty-state">Cache cleared. Click "Fetch Tags" to reload data.</td></tr>';
            this.countSpan.textContent = '0';
            this.totalSpan.textContent = '0';
            this.loadMoreBtn.style.display = 'none';
            this.testUrlsBtn.style.display = 'none';
            this.updatePagination();
            this.loadingStatus.textContent = '✓ Cache cleared';
            setTimeout(() => {
                this.loadingStatus.textContent = '';
            }, 3000);
        }
    }

    loadSavedKey() {
        if (this.apiKey) {
            this.apiKeyInput.value = this.apiKey;
            this.fetchBtn.disabled = false;
            this.keyStatus.textContent = '✓ Key saved';
        }
    }

    saveApiKey() {
        const key = this.apiKeyInput.value.trim();
        if (!key) {
            alert('Please enter an API key');
            return;
        }
        
        this.apiKey = key;
        localStorage.setItem('raindrop_api_key', key);
        this.fetchBtn.disabled = false;
        this.keyStatus.textContent = '✓ Key saved';
        
        setTimeout(() => {
            this.keyStatus.textContent = '';
        }, 3000);
    }

    async fetchData() {
        if (!this.apiKey) {
            alert('Please save your API key first');
            return;
        }

        this.fetchBtn.disabled = true;
        this.loadingStatus.textContent = 'Checking cache...';
        this.tableBody.innerHTML = '<tr><td colspan="4" style="text-align: center;">Loading...</td></tr>';

        try {
            // Check if we have cached processed data and tag list
            const cachedData = this.getFromCache('raindrop_tags_data');
            const cachedAllTags = this.getFromCache('raindrop_all_single_tags');
            const cachedIndex = this.getFromCache('raindrop_processed_index');
            
            if (cachedData && cachedAllTags) {
                this.loadingStatus.textContent = '✓ Loaded from cache';
                this.tagsWithSingleUrl = cachedData;
                this.allSingleTags = cachedAllTags;
                this.processedIndex = cachedIndex || 0;
                this.displayTagList();
                this.fetchBtn.disabled = false;
                return;
            }

            this.loadingStatus.textContent = 'Fetching tags...';
            
            // Fetch all tags with counts
            const tagsWithCount = await this.fetchAllTags();
            
            // Filter tags with count = 1 and store them
            this.allSingleTags = tagsWithCount.filter(tag => tag.count === 1);
            this.processedIndex = 0;
            this.tagsWithSingleUrl = [];
            
                        // Cache the full list of single tags
            this.saveToCache('raindrop_all_single_tags', this.allSingleTags);
            this.saveToCache('raindrop_processed_index', this.processedIndex);
            
            this.loadingStatus.textContent = `Found ${this.allSingleTags.length} tags with single URLs.`;
            
            // Display tags in pagination view
            this.displayTagList();
            
        } catch (error) {
            console.error('Error:', error);
            this.loadingStatus.textContent = '';
            this.showError(error.message);
        } finally {
            this.fetchBtn.disabled = false;
        }
    }

    displayTagList() {
        this.totalSpan.textContent = this.allSingleTags.length;
        
        if (this.allSingleTags.length === 0) {
            this.tableBody.innerHTML = '<tr><td colspan="5" class="empty-state">No tags with single URLs found</td></tr>';
            this.updatePagination();
            return;
        }

        // Store existing URL test statuses before regenerating
        const urlStatuses = new Map();
        document.querySelectorAll('.url-status').forEach(cell => {
            const url = cell.dataset.url;
            const badge = cell.querySelector('.status-badge');
            if (badge && url) {
                urlStatuses.set(url, {
                    text: badge.textContent,
                    className: badge.className,
                    title: badge.title || ''
                });
            }
        });

        // Get tags for current page
        const startIndex = this.currentPage * this.tagsPerPage;
        const endIndex = Math.min(startIndex + this.tagsPerPage, this.allSingleTags.length);
        const pageTags = this.allSingleTags.slice(startIndex, endIndex);

        this.tableBody.innerHTML = pageTags.map(tagObj => {
            const tag = tagObj._id;
            // Check if we have bookmark data for this tag
            const cachedItem = this.tagsWithSingleUrl.find(item => item.tag === tag);
            
            if (cachedItem) {
                const url = cachedItem.bookmark.link;
                const savedStatus = urlStatuses.get(url);
                
                // Get other tags (excluding the current one)
                const otherTags = cachedItem.bookmark.tags
                    .filter(t => t !== tag)
                    .map(t => this.escapeHtml(t))
                    .join(', ');
                
                // Show full data
                return `
                    <tr data-raindrop-id="${cachedItem.bookmark._id}" data-tag="${this.escapeHtml(tag)}">
                        <td><span class="tag-badge">${this.escapeHtml(tag)}</span></td>
                        <td>
                            <div class="bookmark-title">${this.escapeHtml(cachedItem.bookmark.title || 'Untitled')}</div>
                            <div class="bookmark-date">${this.formatDate(cachedItem.bookmark.created)}</div>
                            ${otherTags ? `<div class="other-tags">Other tags: ${otherTags}</div>` : ''}
                        </td>
                        <td><a href="${this.escapeHtml(url)}" target="_blank">${this.escapeHtml(url)}</a></td>
                        <td class="url-status" data-url="${this.escapeHtml(url)}">
                            <span class="${savedStatus ? savedStatus.className : 'status-badge status-unknown'}" 
                                  ${savedStatus && savedStatus.title ? `title="${savedStatus.title}"` : ''}>
                                ${savedStatus ? savedStatus.text : 'Not tested'}
                            </span>
                        </td>
                        <td class="action-buttons">
                            <button class="btn btn-small btn-warning delete-tag-btn" 
                                    data-id="${cachedItem.bookmark._id}" 
                                    data-tag="${this.escapeHtml(tag)}">
                                Delete Tag
                            </button>
                            <button class="btn btn-small btn-danger delete-url-btn" 
                                    data-id="${cachedItem.bookmark._id}" 
                                    data-tag="${this.escapeHtml(tag)}">
                                Delete URL
                            </button>
                        </td>
                    </tr>
                `;
            } else {
                // Show tag only with load button
                return `
                    <tr data-tag="${this.escapeHtml(tag)}" class="tag-only-row">
                        <td><span class="tag-badge">${this.escapeHtml(tag)}</span></td>
                        <td colspan="3" class="loading-placeholder">
                            <button class="btn btn-small btn-primary load-details-btn" data-tag="${this.escapeHtml(tag)}">
                                Load Details
                            </button>
                        </td>
                        <td class="action-buttons">
                            <span class="text-muted">Load details first</span>
                        </td>
                    </tr>
                `;
            }
        }).join('');

        // Attach event listeners
        document.querySelectorAll('.load-details-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.loadTagDetails(e));
        });
        
        document.querySelectorAll('.delete-tag-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.deleteTag(e));
        });
        
        document.querySelectorAll('.delete-url-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.deleteUrl(e));
        });

        this.updatePagination();
        this.countSpan.textContent = this.tagsWithSingleUrl.length;
    }

    async loadTagDetails(event) {
        const btn = event.target;
        const tag = btn.dataset.tag;
        
        btn.disabled = true;
        btn.textContent = 'Loading...';

        try {
            // Check cache first
            const cacheKey = `raindrop_bookmark_${tag}`;
            let bookmark = this.getFromCache(cacheKey);
            
            if (!bookmark) {
                // Fetch from API
                const response = await fetch(`${API_BASE_URL}/raindrops/0?search=%23${encodeURIComponent(tag)}`, {
                    headers: {
                        'Authorization': `Bearer ${this.apiKey}`
                    }
                });

                if (!response.ok) {
                    throw new Error(`Failed to fetch: ${response.statusText}`);
                }

                const data = await response.json();
                if (data.items && data.items.length > 0) {
                    bookmark = data.items[0];
                    this.saveToCache(cacheKey, bookmark);
                } else {
                    throw new Error('No bookmark found for this tag');
                }
            }

            // Add to loaded data
            this.tagsWithSingleUrl.push({
                tag: tag,
                bookmark: bookmark
            });
            this.saveToCache('raindrop_tags_data', this.tagsWithSingleUrl);

            // Refresh display
            this.displayTagList();
            
        } catch (error) {
            console.error('Error loading tag details:', error);
            btn.disabled = false;
            btn.textContent = 'Load Details';
            alert(`Error: ${error.message}`);
        }
    }

    changePage(delta) {
        const newPage = this.currentPage + delta;
        const maxPage = Math.ceil(this.allSingleTags.length / this.tagsPerPage) - 1;
        
        if (newPage >= 0 && newPage <= maxPage) {
            this.currentPage = newPage;
            this.displayTagList();
            
            // Scroll to top of table
            document.querySelector('#results').scrollIntoView({ behavior: 'smooth' });
        }
    }

    updatePagination() {
        const totalPages = Math.ceil(this.allSingleTags.length / this.tagsPerPage);
        
        if (totalPages <= 1) {
            this.prevPageBtn.style.display = 'none';
            this.nextPageBtn.style.display = 'none';
            this.pageInfo.style.display = 'none';
        } else {
            this.prevPageBtn.style.display = 'inline-block';
            this.nextPageBtn.style.display = 'inline-block';
            this.pageInfo.style.display = 'inline-block';
            
            this.prevPageBtn.disabled = this.currentPage === 0;
            this.nextPageBtn.disabled = this.currentPage === totalPages - 1;
            
            const startItem = this.currentPage * this.tagsPerPage + 1;
            const endItem = Math.min((this.currentPage + 1) * this.tagsPerPage, this.allSingleTags.length);
            this.pageInfo.textContent = `Page ${this.currentPage + 1} of ${totalPages} (${startItem}-${endItem} of ${this.allSingleTags.length})`;
        }
        
        // Show/hide Load All button
        const loadButtons = document.querySelectorAll('.load-details-btn');
        if (loadButtons.length > 0 && this.allSingleTags.length > 0) {
            this.loadMoreBtn.style.display = 'inline-block';
            this.loadMoreBtn.textContent = 'Load All on Page';
            this.testUrlsBtn.style.display = 'inline-block';
        } else {
            this.loadMoreBtn.style.display = 'none';
            this.testUrlsBtn.style.display = this.tagsWithSingleUrl.length > 0 ? 'inline-block' : 'none';
        }
    }

    async loadMoreTags() {
        // Load details for all tags on current page that haven't been loaded yet
        const loadButtons = document.querySelectorAll('.load-details-btn');
        
        if (loadButtons.length === 0) {
            this.loadingStatus.textContent = '✓ All tags on this page are loaded';
            setTimeout(() => {
                this.loadingStatus.textContent = '';
            }, 2000);
            return;
        }

        this.loadMoreBtn.disabled = true;
        this.loadingStatus.textContent = `Loading ${loadButtons.length} tags...`;

        for (let i = 0; i < loadButtons.length; i++) {
            const btn = loadButtons[i];
            await this.loadTagDetails({ target: btn });
            
            this.loadingStatus.textContent = `Loading tags... (${i + 1}/${loadButtons.length})`;
            
            // Small delay between requests
            if (i < loadButtons.length - 1) {
                await new Promise(resolve => setTimeout(resolve, 300));
            }
        }

        this.loadMoreBtn.disabled = false;
        this.loadingStatus.textContent = `✓ Loaded all tags on this page`;
        
        setTimeout(() => {
            this.loadingStatus.textContent = '';
        }, 3000);
    }

    async fetchAllTags() {
        // Check cache first
        const cachedTags = this.getFromCache('raindrop_all_tags');
        if (cachedTags) {
            return cachedTags;
        }

        // Fetch tags from collection 0 (all bookmarks)
        const response = await fetch(`${API_BASE_URL}/tags/0`, {
            headers: {
                'Authorization': `Bearer ${this.apiKey}`
            }
        });

        if (!response.ok) {
            if (response.status === 401) {
                throw new Error('Invalid API key. Please check your credentials.');
            }
            if (response.status === 429) {
                throw new Error('Rate limit exceeded. Please wait a moment and try again.');
            }
            throw new Error(`Failed to fetch tags: ${response.statusText}`);
        }

        const data = await response.json();
        const tags = data.items || [];
        
        
        // Cache the tags
        this.saveToCache('raindrop_all_tags', tags);
        
        return tags;
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    formatDate(dateString) {
        if (!dateString) return 'Unknown date';
        
        const date = new Date(dateString);
        const now = new Date();
        const diffTime = Math.abs(now - date);
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        
        // Format: "Jan 15, 2025 (5 days ago)"
        const formattedDate = date.toLocaleDateString('en-US', { 
            year: 'numeric', 
            month: 'short', 
            day: 'numeric' 
        });
        
        let relativeTime = '';
        if (diffDays === 0) {
            relativeTime = 'today';
        } else if (diffDays === 1) {
            relativeTime = 'yesterday';
        } else if (diffDays < 7) {
            relativeTime = `${diffDays} days ago`;
        } else if (diffDays < 30) {
            const weeks = Math.floor(diffDays / 7);
            relativeTime = `${weeks} week${weeks > 1 ? 's' : ''} ago`;
        } else if (diffDays < 365) {
            const months = Math.floor(diffDays / 30);
            relativeTime = `${months} month${months > 1 ? 's' : ''} ago`;
        } else {
            const years = Math.floor(diffDays / 365);
            relativeTime = `${years} year${years > 1 ? 's' : ''} ago`;
        }
        
        return `${formattedDate} (${relativeTime})`;
    }

    async deleteTag(event) {
        const btn = event.target;
        const raindropId = btn.dataset.id;
        const tag = btn.dataset.tag;

        btn.disabled = true;
        btn.textContent = 'Deleting...';

        try {
            // Find the bookmark from our cached data
            const item = this.tagsWithSingleUrl.find(i => i.bookmark._id.toString() === raindropId);
            if (!item) {
                throw new Error('Bookmark not found');
            }
            
            const bookmark = item.bookmark;
            const updatedTags = bookmark.tags.filter(t => t !== tag);

            // Remove the tag from the bookmark (keep the URL)
            const response = await fetch(`${API_BASE_URL}/raindrop/${raindropId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    tags: updatedTags
                })
            });

            if (!response.ok) {
                throw new Error(`Failed to delete tag: ${response.statusText}`);
            }

            // Remove the row from the table
            const row = btn.closest('tr');
            row.style.opacity = '0';
            setTimeout(() => {
                row.remove();
                this.countSpan.textContent = parseInt(this.countSpan.textContent) - 1;
                
                if (document.querySelectorAll('#tableBody tr').length === 0) {
                    this.tableBody.innerHTML = '<tr><td colspan="5" class="empty-state">No tags with single URLs found</td></tr>';
                }
            }, 300);

            // Remove from cache
            const cacheKey = `raindrop_bookmark_${tag}`;
            localStorage.removeItem(cacheKey);
            
            // Update the cached full data
            this.tagsWithSingleUrl = this.tagsWithSingleUrl.filter(item => item.bookmark._id.toString() !== raindropId);
            this.saveToCache('raindrop_tags_data', this.tagsWithSingleUrl);
            
            // Remove from the all tags list as well
            this.allSingleTags = this.allSingleTags.filter(t => t._id !== tag);
            this.saveToCache('raindrop_all_single_tags', this.allSingleTags);
            
            // Refresh display
            this.displayTagList();

            this.showSuccess('Tag removed successfully!');

        } catch (error) {
            console.error('Error deleting tag:', error);
            alert(`Error: ${error.message}`);
            btn.disabled = false;
            btn.textContent = 'Delete Tag';
        }
    }

    async deleteUrl(event) {
        const btn = event.target;
        const raindropId = btn.dataset.id;
        const tag = btn.dataset.tag;

        btn.disabled = true;
        btn.textContent = 'Deleting...';

        try {
            // Delete the entire bookmark/URL from Raindrop
            const response = await fetch(`${API_BASE_URL}/raindrop/${raindropId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`
                }
            });

            if (!response.ok) {
                throw new Error(`Failed to delete URL: ${response.statusText}`);
            }

            // Remove the row from the table
            const row = btn.closest('tr');
            row.style.opacity = '0';
            setTimeout(() => {
                row.remove();
                this.countSpan.textContent = parseInt(this.countSpan.textContent) - 1;
                
                if (document.querySelectorAll('#tableBody tr').length === 0) {
                    this.tableBody.innerHTML = '<tr><td colspan="5" class="empty-state">No tags with single URLs found</td></tr>';
                }
            }, 300);

            // Remove from cache
            const cacheKey = `raindrop_bookmark_${tag}`;
            localStorage.removeItem(cacheKey);
            
            // Update the cached full data
            this.tagsWithSingleUrl = this.tagsWithSingleUrl.filter(item => item.bookmark._id.toString() !== raindropId);
            this.saveToCache('raindrop_tags_data', this.tagsWithSingleUrl);
            
            // Remove from the all tags list as well
            this.allSingleTags = this.allSingleTags.filter(t => t._id !== tag);
            this.saveToCache('raindrop_all_single_tags', this.allSingleTags);
            
            // Refresh display
            this.displayTagList();

            this.showSuccess('URL deleted successfully!');

        } catch (error) {
            console.error('Error deleting URL:', error);
            alert(`Error: ${error.message}`);
            btn.disabled = false;
            btn.textContent = 'Delete URL';
        }
    }

    async testAllUrls() {
        const statusCells = document.querySelectorAll('.url-status');
        if (statusCells.length === 0) return;

        // Filter to only test cells that haven't been tested yet
        const untestedCells = Array.from(statusCells).filter(cell => {
            const badge = cell.querySelector('.status-badge');
            return badge && badge.textContent.trim() === 'Not tested';
        });

        if (untestedCells.length === 0) {
            this.loadingStatus.textContent = 'All URLs already tested';
            setTimeout(() => {
                this.loadingStatus.textContent = '';
            }, 2000);
            return;
        }

        this.testUrlsBtn.disabled = true;
        this.testUrlsBtn.textContent = 'Testing...';
        this.loadingStatus.textContent = `Testing ${untestedCells.length} untested URLs...`;

        let tested = 0;
        for (const cell of untestedCells) {
            const url = cell.dataset.url;
            const badge = cell.querySelector('.status-badge');
            
            badge.textContent = 'Testing...';
            badge.className = 'status-badge status-testing';

            const status = await this.testUrl(url);
            
            if (status === 'accessible') {
                badge.textContent = '✓ Works';
                badge.className = 'status-badge status-success';
            } else if (status === 'not-found') {
                badge.textContent = '✗ 404 Not Found';
                badge.className = 'status-badge status-error';
            } else if (status === 'forbidden') {
                badge.textContent = '✗ 403 Forbidden';
                badge.className = 'status-badge status-error';
            } else if (status === 'unauthorized') {
                badge.textContent = '⚠ 401 Auth Required';
                badge.className = 'status-badge status-warning';
            } else if (status === 'server-error') {
                badge.textContent = '✗ Server Error';
                badge.className = 'status-badge status-error';
            } else if (status === 'client-error') {
                badge.textContent = '✗ Client Error';
                badge.className = 'status-badge status-error';
            } else if (status === 'timeout') {
                badge.textContent = '⏱ Timeout';
                badge.className = 'status-badge status-warning';
                badge.title = 'Request timed out after 10 seconds';
            } else if (status === 'dns-error') {
                badge.textContent = '✗ Domain Not Found';
                badge.className = 'status-badge status-error';
            } else if (status === 'ssl-error') {
                badge.textContent = '⚠ SSL Error';
                badge.className = 'status-badge status-warning';
                badge.title = 'SSL certificate problem';
            } else if (status === 'connection-error') {
                badge.textContent = '✗ Cannot Connect';
                badge.className = 'status-badge status-error';
            } else if (status === 'unreachable') {
                badge.textContent = '✗ Unreachable';
                badge.className = 'status-badge status-error';
            } else {
                badge.textContent = '✗ Error';
                badge.className = 'status-badge status-error';
            }

            tested++;
            this.loadingStatus.textContent = `Tested ${tested}/${untestedCells.length} URLs`;

            // Small delay between tests
            await new Promise(resolve => setTimeout(resolve, 300));
        }

        this.testUrlsBtn.disabled = false;
        this.testUrlsBtn.textContent = 'Test URLs';
        this.loadingStatus.textContent = `✓ Tested ${tested} URLs`;
        
        setTimeout(() => {
            this.loadingStatus.textContent = '';
        }, 3000);
    }

    async testUrl(url) {
        try {
            // Use PHP proxy to check URL
            const response = await fetch('check-url.php', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ url: url })
            });

            if (!response.ok) {
                return 'error';
            }

            const data = await response.json();
            return data.status;

        } catch (error) {
            console.error('Error checking URL:', error);
            return 'error';
        }
    }

    showError(message) {
        const existingError = document.querySelector('.error-message');
        if (existingError) {
            existingError.remove();
        }

        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-message';
        errorDiv.textContent = message;
        
        const container = document.querySelector('.container');
        container.insertBefore(errorDiv, container.firstChild);

        setTimeout(() => {
            errorDiv.remove();
        }, 5000);
    }

    showSuccess(message) {
        this.loadingStatus.textContent = `✓ ${message}`;
        setTimeout(() => {
            this.loadingStatus.textContent = '';
        }, 3000);
    }

    saveToCache(key, data) {
        const cacheItem = {
            data: data,
            timestamp: Date.now()
        };
        try {
            localStorage.setItem(key, JSON.stringify(cacheItem));
        } catch (e) {
            console.error('Failed to save to cache:', e);
        }
    }

    getFromCache(key) {
        try {
            const cached = localStorage.getItem(key);
            if (!cached) return null;

            const cacheItem = JSON.parse(cached);
            const age = Date.now() - cacheItem.timestamp;

            // Check if cache is expired
            if (age > this.cacheExpiry) {
                localStorage.removeItem(key);
                return null;
            }

            return cacheItem.data;
        } catch (e) {
            console.error('Failed to read from cache:', e);
            return null;
        }
    }

    clearCache() {
        const keys = Object.keys(localStorage);
        keys.forEach(key => {
            if (key.startsWith('raindrop_')) {
                localStorage.removeItem(key);
            }
        });
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new RaindropManager();
});
