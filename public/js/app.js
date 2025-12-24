// Library Management System
class LibraryApp {
    constructor() {
        this.currentSection = 'books';
        this.books = [];
        this.members = [];
        this.loans = [];
        this.token = localStorage.getItem('token') || '';
        this.selectedBook = null;
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.showSection('books');
        this.loadData();
    }

    setupEventListeners() {
        // Navigation
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.showSection(e.target.dataset.section);
            });
        });

        // Forms
        document.getElementById('addBookForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.addBook();
        });

        document.getElementById('addMemberForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.addMember();
        });

        document.getElementById('borrowForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.borrowBook();
        });

        // Book selection for preview
        document.getElementById('bookIdBorrow')?.addEventListener('change', (e) => {
            const bookId = e.target.value;
            this.updateBookPreview(bookId);
        });

        const loginForm = document.getElementById('loginForm');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.login();
            });
        }

        const logoutBtn = document.getElementById('logoutBtn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => {
                localStorage.removeItem('token');
                this.token = '';
                window.location.href = '/login';
            });
        }
    }

    showSection(sectionName) {
        // Update navigation
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-section="${sectionName}"]`).classList.add('active');

        // Show section
        document.querySelectorAll('.section').forEach(section => {
            section.classList.remove('active');
        });
        document.getElementById(`${sectionName}Section`).classList.add('active');

        this.currentSection = sectionName;
        this.loadData();
    }

    async loadData() {
        try {
            await Promise.all([
                this.loadBooks(),
                this.loadMembers(),
                this.loadLoans()
            ]);
            this.updateTables();
        } catch (error) {
            this.showMessage('Error loading data: ' + error.message, 'error');
        }
    }

    async loadBooks() {
        const response = await fetch('/api/books');
        if (response.ok) {
            this.books = await response.json();
        } else {
            throw new Error('Failed to load books');
        }
    }

    async loadMembers() {
        const response = await fetch('/api/members');
        if (response.ok) {
            this.members = await response.json();
        } else {
            throw new Error('Failed to load members');
        }
    }

    async loadLoans() {
        const response = await fetch('/api/loans');
        if (response.ok) {
            this.loans = await response.json();
        } else {
            throw new Error('Failed to load loans');
        }
    }

    updateTables() {
        this.updateBooksGrid();
        this.updateMembersTable();
        this.updateLoansGrid();
        this.updateBorrowForm();
    }

    updateBooksGrid() {
        const grid = document.querySelector('#booksGrid');
        if (!grid) return;
        
        grid.innerHTML = '';

        this.books.forEach(book => {
            const card = document.createElement('div');
            card.className = 'book-card';
            card.innerHTML = `
                <img src="${book.imageUrl || 'https://via.placeholder.com/300x400?text=No+Image'}" 
                     alt="${book.title}" 
                     class="book-image"
                     onerror="this.src='https://via.placeholder.com/300x400?text=No+Image'">
                <div class="book-content">
                    <div class="book-genre">${book.genre || book.category || 'General'}</div>
                    <h3 class="book-title">${book.title}</h3>
                    <p class="book-author">by ${book.author}</p>
                    ${book.description ? `<p class="book-description">${book.description}</p>` : ''}
                    <div class="book-meta">
                        <div class="book-price">$${book.price ? book.price.toFixed(2) : '0.00'}</div>
                        <div class="book-copies">${book.copies} available</div>
                    </div>
                    <div class="book-actions">
                        <button class="btn btn-small" onclick="app.editBook('${book._id}')">Edit</button>
                        <button class="btn btn-danger btn-small" onclick="app.deleteBook('${book._id}')">Delete</button>
                    </div>
                </div>
            `;
            grid.appendChild(card);
        });
    }

    updateMembersTable() {
        const tbody = document.querySelector('#membersTable tbody');
        if (!tbody) return;
        
        tbody.innerHTML = '';

        this.members.forEach(member => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${member.name}</td>
                <td>${member.email}</td>
                <td>${new Date(member.createdAt).toLocaleDateString()}</td>
                <td>
                    <button class="btn btn-small" onclick="app.editMember('${member._id}')">Edit</button>
                    <button class="btn btn-danger btn-small" onclick="app.deleteMember('${member._id}')">Delete</button>
                </td>
            `;
            tbody.appendChild(row);
        });
    }

    updateLoansGrid() {
        const grid = document.querySelector('#loansGrid');
        if (!grid) return;
        
        grid.innerHTML = '';

        this.loans.forEach(loan => {
            const now = new Date();
            const dueDate = new Date(loan.dueAt);
            const isOverdue = !loan.returnedAt && dueDate < now;
            const status = loan.returnedAt ? 'returned' : (isOverdue ? 'overdue' : 'active');
            const statusText = loan.returnedAt ? 'Returned' : (isOverdue ? 'Overdue' : 'Active');

            const card = document.createElement('div');
            card.className = `loan-card ${status}`;
            card.innerHTML = `
                <div class="loan-header">
                    <div class="loan-book-info">
                        <div class="loan-book-title">${loan.book?.title || 'N/A'}</div>
                        <div class="loan-member">👤 ${loan.member?.name || 'N/A'}</div>
                    </div>
                    <div class="loan-status ${status}">${statusText}</div>
                </div>
                <div class="loan-dates">
                    <div class="loan-date">
                        <div class="loan-date-label">Borrowed</div>
                        <div class="loan-date-value">${new Date(loan.borrowedAt).toLocaleDateString()}</div>
                    </div>
                    <div class="loan-date">
                        <div class="loan-date-label">Due Date</div>
                        <div class="loan-date-value">${dueDate.toLocaleDateString()}</div>
                    </div>
                </div>
                ${!loan.returnedAt ? 
                    `<button class="btn btn-secondary" style="width: 100%; margin: 0;" onclick="app.returnBook('${loan._id}')">Return Book</button>` 
                    : 
                    `<div style="text-align: center; color: #059669; font-weight: 600;">✓ Returned on ${new Date(loan.returnedAt).toLocaleDateString()}</div>`
                }
            `;
            grid.appendChild(card);
        });
    }

    updateBorrowForm() {
        const bookSelect = document.getElementById('bookIdBorrow');
        const memberSelect = document.getElementById('memberIdBorrow');

        if (!bookSelect || !memberSelect) return;

        // Update book options
        bookSelect.innerHTML = '<option value="">Select a book</option>';
        this.books.filter(book => book.copies > 0).forEach(book => {
            const option = document.createElement('option');
            option.value = book._id;
            option.textContent = `${book.title} by ${book.author}`;
            option.dataset.book = JSON.stringify(book);
            bookSelect.appendChild(option);
        });

        // Update member options
        memberSelect.innerHTML = '<option value="">Select a member</option>';
        this.members.forEach(member => {
            const option = document.createElement('option');
            option.value = member._id;
            option.textContent = `${member.name} (${member.email})`;
            memberSelect.appendChild(option);
        });

        // Reset preview
        this.updateBookPreview(null);
    }

    updateBookPreview(bookId) {
        const preview = document.getElementById('bookPreview');
        if (!preview) return;

        if (!bookId) {
            preview.innerHTML = `
                <div style="text-align: center; padding: 40px; color: #9ca3af;">
                    <p style="font-size: 3rem; margin-bottom: 16px;">📚</p>
                    <p style="font-size: 1.1rem;">Select a book to see preview</p>
                </div>
            `;
            return;
        }

        const book = this.books.find(b => b._id === bookId);
        if (!book) return;

        preview.innerHTML = `
            <img src="${book.imageUrl || 'https://via.placeholder.com/300x400?text=No+Image'}" 
                 alt="${book.title}" 
                 class="book-preview-image"
                 onerror="this.src='https://via.placeholder.com/300x400?text=No+Image'">
            <div class="book-preview-title">${book.title}</div>
            <div class="book-preview-author">by ${book.author}</div>
            ${book.description ? `<p style="color: #6b7280; margin-bottom: 16px;">${book.description}</p>` : ''}
            <div class="book-preview-meta">
                <div class="preview-meta-item">
                    <div class="preview-meta-label">Price</div>
                    <div class="preview-meta-value">$${book.price ? book.price.toFixed(2) : '0.00'}</div>
                </div>
                <div class="preview-meta-item">
                    <div class="preview-meta-label">Available</div>
                    <div class="preview-meta-value" style="color: #3b82f6;">${book.copies}</div>
                </div>
            </div>
        `;
    }

    async addBook() {
        const form = document.getElementById('addBookForm');
        const formData = new FormData(form);
        const data = Object.fromEntries(formData);

        // Trim string fields - ensure genre is preserved if provided
        if (data.genre !== undefined && data.genre !== null) {
            data.genre = String(data.genre).trim();
            if (data.genre === '') delete data.genre;
        }
        if (data.description !== undefined && data.description !== null) {
            data.description = String(data.description).trim();
            if (data.description === '') delete data.description;
        }
        if (data.isbn !== undefined && data.isbn !== null) {
            data.isbn = String(data.isbn).trim();
            if (data.isbn === '') data.isbn = null;
        }
        if (data.imageUrl !== undefined && data.imageUrl !== null) {
            data.imageUrl = String(data.imageUrl).trim();
            if (data.imageUrl === '') delete data.imageUrl;
        }

        try {
            const response = await fetch('/api/books', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...this.authHeaders() },
                body: JSON.stringify(data)
            });
            
            if (response.status === 401) return this.redirectToLogin();

            if (response.ok) {
                this.showMessage('Book added successfully!', 'success');
                form.reset();
                this.loadData();
            } else {
                const error = await response.json();
                throw new Error(error.message);
            }
        } catch (error) {
            this.showMessage('Error adding book: ' + error.message, 'error');
        }
    }

    async addMember() {
        const form = document.getElementById('addMemberForm');
        const formData = new FormData(form);
        const data = Object.fromEntries(formData);

        try {
            const response = await fetch('/api/members', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...this.authHeaders() },
                body: JSON.stringify(data)
            });
            if (response.status === 401) return this.redirectToLogin();

            if (response.ok) {
                this.showMessage('Member added successfully!', 'success');
                form.reset();
                this.loadData();
            } else {
                const error = await response.json();
                throw new Error(error.message);
            }
        } catch (error) {
            this.showMessage('Error adding member: ' + error.message, 'error');
        }
    }

    async borrowBook() {
        const form = document.getElementById('borrowForm');
        const formData = new FormData(form);
        const data = {
            bookId: formData.get('bookId'),
            memberId: formData.get('memberId'),
            days: parseInt(formData.get('days'))
        };

        try {
            const response = await fetch('/api/loans/borrow', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...this.authHeaders() },
                body: JSON.stringify(data)
            });
            if (response.status === 401) return this.redirectToLogin();

            if (response.ok) {
                this.showMessage('Book borrowed successfully!', 'success');
                form.reset();
                this.updateBookPreview(null);
                this.loadData();
            } else {
                const error = await response.json();
                throw new Error(error.message);
            }
        } catch (error) {
            this.showMessage('Error borrowing book: ' + error.message, 'error');
        }
    }

    async returnBook(loanId) {
        try {
            const response = await fetch(`/api/loans/${loanId}/return`, {
                method: 'POST',
                headers: { ...this.authHeaders() }
            });
            if (response.status === 401) return this.redirectToLogin();

            if (response.ok) {
                this.showMessage('Book returned successfully!', 'success');
                this.loadData();
            } else {
                const error = await response.json();
                throw new Error(error.message);
            }
        } catch (error) {
            this.showMessage('Error returning book: ' + error.message, 'error');
        }
    }

    async deleteBook(bookId) {
        if (!confirm('Are you sure you want to delete this book?')) {
            return;
        }

        try {
            const response = await fetch(`/api/books/${bookId}`, {
                method: 'DELETE',
                headers: { ...this.authHeaders() }
            });
            if (response.status === 401) return this.redirectToLogin();

            if (response.ok) {
                this.showMessage('Book deleted successfully!', 'success');
                this.loadData();
            } else {
                const error = await response.json();
                throw new Error(error.message);
            }
        } catch (error) {
            this.showMessage('Error deleting book: ' + error.message, 'error');
        }
    }

    async deleteMember(memberId) {
        const member = this.members.find(m => m._id === memberId);
        const memberName = member ? member.name : 'this member';
        
        if (!confirm(`Are you sure you want to delete ${memberName}? This action cannot be undone.`)) {
            return;
        }

        try {
            const response = await fetch(`/api/members/${memberId}`, {
                method: 'DELETE',
                headers: { ...this.authHeaders() }
            });
            if (response.status === 401) return this.redirectToLogin();

            if (response.ok || response.status === 204) {
                this.showMessage('Member deleted successfully!', 'success');
                this.loadData();
            } else {
                const error = await response.json();
                throw new Error(error.message);
            }
        } catch (error) {
            this.showMessage('Error deleting member: ' + error.message, 'error');
        }
    }

    editBook(bookId) {
        const book = this.books.find(b => b._id === bookId);
        if (!book) {
            this.showMessage('Book not found', 'error');
            return;
        }
        this.showEditBookModal(book);
    }

    showEditBookModal(book) {
        // Create modal if it doesn't exist
        let modal = document.getElementById('editBookModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'editBookModal';
            modal.className = 'modal';
            modal.innerHTML = `
                <div class="modal-content">
                    <div class="modal-header">
                        <h2>Edit Book</h2>
                        <button class="modal-close" onclick="app.closeEditBookModal()">&times;</button>
                    </div>
                    <form id="editBookForm">
                        <input type="hidden" id="editBookId" name="id">
                        <div class="form-group">
                            <label for="editTitle">Title *</label>
                            <input type="text" id="editTitle" name="title" required>
                        </div>
                        <div class="form-group">
                            <label for="editAuthor">Author *</label>
                            <input type="text" id="editAuthor" name="author" required>
                        </div>
                        <div class="form-group">
                            <label for="editIsbn">ISBN</label>
                            <input type="text" id="editIsbn" name="isbn" placeholder="Enter ISBN (optional)">
                        </div>
                        <div class="form-group">
                            <label for="editGenre">Genre</label>
                            <input type="text" id="editGenre" name="genre" placeholder="e.g., Fiction, Science, History">
                        </div>
                        <div class="form-group">
                            <label for="editImageUrl">Image URL</label>
                            <input type="url" id="editImageUrl" name="imageUrl" placeholder="https://example.com/book-cover.jpg">
                        </div>
                        <div class="form-group">
                            <label for="editPrice">Price ($)</label>
                            <input type="number" id="editPrice" name="price" min="0" step="0.01">
                        </div>
                        <div class="form-group">
                            <label for="editDescription">Description</label>
                            <textarea id="editDescription" name="description" placeholder="Brief description of the book..."></textarea>
                        </div>
                        <div class="form-group">
                            <label for="editCopies">Number of Copies *</label>
                            <input type="number" id="editCopies" name="copies" min="0" required>
                        </div>
                        <div class="modal-actions">
                            <button type="button" class="btn btn-secondary" onclick="app.closeEditBookModal()">Cancel</button>
                            <button type="submit" class="btn">Update Book</button>
                        </div>
                    </form>
                </div>
            `;
            document.body.appendChild(modal);
            
            // Setup form submit handler
            document.getElementById('editBookForm').addEventListener('submit', (e) => {
                e.preventDefault();
                this.updateBook();
            });
            
            // Close modal when clicking outside
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    this.closeEditBookModal();
                }
            });
        }

        // Populate form with book data
        document.getElementById('editBookId').value = book._id;
        document.getElementById('editTitle').value = book.title || '';
        document.getElementById('editAuthor').value = book.author || '';
        document.getElementById('editIsbn').value = book.isbn || '';
        document.getElementById('editGenre').value = book.genre || book.category || '';
        document.getElementById('editImageUrl').value = book.imageUrl || '';
        document.getElementById('editPrice').value = book.price || 0;
        document.getElementById('editDescription').value = book.description || '';
        document.getElementById('editCopies').value = book.copies || 1;

        // Show modal
        modal.style.display = 'flex';
    }

    closeEditBookModal() {
        const modal = document.getElementById('editBookModal');
        if (modal) {
            modal.style.display = 'none';
        }
    }

    async updateBook() {
        const form = document.getElementById('editBookForm');
        const formData = new FormData(form);
        const data = Object.fromEntries(formData);
        const bookId = data.id;
        delete data.id;

        // Trim string fields - ensure genre is preserved if provided
        if (data.genre !== undefined && data.genre !== null) {
            data.genre = String(data.genre).trim();
            if (data.genre === '') delete data.genre;
        }
        if (data.description !== undefined && data.description !== null) {
            data.description = String(data.description).trim();
            if (data.description === '') delete data.description;
        }
        if (data.isbn !== undefined && data.isbn !== null) {
            data.isbn = String(data.isbn).trim();
            if (data.isbn === '') data.isbn = null;
        }
        if (data.imageUrl !== undefined && data.imageUrl !== null) {
            data.imageUrl = String(data.imageUrl).trim();
            if (data.imageUrl === '') delete data.imageUrl;
        }

        try {
            const response = await fetch(`/api/books/${bookId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', ...this.authHeaders() },
                body: JSON.stringify(data)
            });
            
            if (response.status === 401) return this.redirectToLogin();

            if (response.ok) {
                this.showMessage('Book updated successfully!', 'success');
                this.closeEditBookModal();
                this.loadData();
            } else {
                const error = await response.json();
                throw new Error(error.message);
            }
        } catch (error) {
            this.showMessage('Error updating book: ' + error.message, 'error');
        }
    }

    authHeaders() {
        return this.token ? { Authorization: `Bearer ${this.token}` } : {};
    }

    redirectToLogin() {
        this.showMessage('Session expired. Redirecting to login...', 'error');
        setTimeout(() => { window.location.href = '/login'; }, 800);
    }

    async login() {
        const form = document.getElementById('loginForm');
        const data = Object.fromEntries(new FormData(form));
        try {
            const res = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.message || 'Login failed');
            }
            const payload = await res.json();
            this.token = payload.token;
            localStorage.setItem('token', this.token);
            this.showMessage('Logged in successfully', 'success');
        } catch (e) {
            this.showMessage(e.message, 'error');
        }
    }

    editMember(memberId) {
        const member = this.members.find(m => m._id === memberId);
        if (!member) {
            this.showMessage('Member not found', 'error');
            return;
        }
        this.showEditMemberModal(member);
    }

    showEditMemberModal(member) {
        // Create modal if it doesn't exist
        let modal = document.getElementById('editMemberModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'editMemberModal';
            modal.className = 'modal';
            modal.innerHTML = `
                <div class="modal-content">
                    <div class="modal-header">
                        <h2>Edit Member</h2>
                        <button class="modal-close" onclick="app.closeEditMemberModal()">&times;</button>
                    </div>
                    <form id="editMemberForm">
                        <input type="hidden" id="editMemberId" name="id">
                        <div class="form-group">
                            <label for="editMemberName">Name *</label>
                            <input type="text" id="editMemberName" name="name" required>
                        </div>
                        <div class="form-group">
                            <label for="editMemberEmail">Email *</label>
                            <input type="email" id="editMemberEmail" name="email" required>
                        </div>
                        <div class="modal-actions">
                            <button type="button" class="btn btn-secondary" onclick="app.closeEditMemberModal()">Cancel</button>
                            <button type="submit" class="btn">Update Member</button>
                        </div>
                    </form>
                </div>
            `;
            document.body.appendChild(modal);
            
            // Setup form submit handler
            document.getElementById('editMemberForm').addEventListener('submit', (e) => {
                e.preventDefault();
                this.updateMember();
            });
            
            // Close modal when clicking outside
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    this.closeEditMemberModal();
                }
            });
        }

        // Populate form with member data
        document.getElementById('editMemberId').value = member._id;
        document.getElementById('editMemberName').value = member.name || '';
        document.getElementById('editMemberEmail').value = member.email || '';

        // Show modal
        modal.style.display = 'flex';
    }

    closeEditMemberModal() {
        const modal = document.getElementById('editMemberModal');
        if (modal) {
            modal.style.display = 'none';
        }
    }

    async updateMember() {
        const form = document.getElementById('editMemberForm');
        const formData = new FormData(form);
        const data = Object.fromEntries(formData);
        const memberId = data.id;
        delete data.id;

        try {
            const response = await fetch(`/api/members/${memberId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', ...this.authHeaders() },
                body: JSON.stringify(data)
            });
            
            if (response.status === 401) return this.redirectToLogin();

            if (response.ok) {
                this.showMessage('Member updated successfully!', 'success');
                this.closeEditMemberModal();
                this.loadData();
            } else {
                const error = await response.json();
                throw new Error(error.message);
            }
        } catch (error) {
            this.showMessage('Error updating member: ' + error.message, 'error');
        }
    }

    showMessage(message, type = 'info') {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type}`;
        messageDiv.textContent = message;

        const container = document.querySelector('.main-content');
        container.insertBefore(messageDiv, container.firstChild);

        setTimeout(() => {
            messageDiv.remove();
        }, 5000);
    }
}

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    window.app = new LibraryApp();
});