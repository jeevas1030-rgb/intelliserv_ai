class IntelliServeApp {
    constructor() {
        this.currentUser = null;
        this.tickets = [];
        this.selectedTicket = null;
        this.charts = {};
        
        document.addEventListener('DOMContentLoaded', () => this.init());
    }

    init() {
        // Init DB
        if (!localStorage.getItem('USERS_DB')) {
            localStorage.setItem('USERS_DB', JSON.stringify([]));
        }
        if (!localStorage.getItem('TICKETS_DB')) {
            localStorage.setItem('TICKETS_DB', JSON.stringify(CONFIG.MOCK_TICKETS));
        }

        // Check Login
        const sessionEmail = localStorage.getItem('active_session_email');
        if (sessionEmail) {
            this.loadUserSession(sessionEmail);
        } else {
            this.showAuth();
        }
    }

    /* --- LOGIN (BYPASSED) --- */
    doLogin() {
        const email = document.getElementById('loginEmail').value.toLowerCase().trim();
        const loader = document.getElementById('loginLoading');

        if(!email) { alert("Please enter an email"); return; }

        loader.classList.remove('hidden');

        setTimeout(() => {
            let users = JSON.parse(localStorage.getItem('USERS_DB'));
            let user = users.find(u => u.email === email);

            if (!user) {
                const namePart = email.split('@')[0];
                user = {
                    name: namePart.charAt(0).toUpperCase() + namePart.slice(1),
                    email: email,
                    role: "Support Agent",
                    avatar: `https://ui-avatars.com/api/?name=${namePart}&background=0f172a&color=fff`
                };
                users.push(user);
                localStorage.setItem('USERS_DB', JSON.stringify(users));
            }

            localStorage.setItem('active_session_email', email);
            this.loadUserSession(email);

        }, 500);
    }

    loadUserSession(email) {
        const users = JSON.parse(localStorage.getItem('USERS_DB'));
        this.currentUser = users.find(u => u.email === email);
        
        if(!this.currentUser) { this.logout(); return; }

        const ticketData = localStorage.getItem('TICKETS_DB');
        this.tickets = ticketData ? JSON.parse(ticketData) : CONFIG.MOCK_TICKETS;
        
        this.showApp();
    }

    logout() {
        localStorage.removeItem('active_session_email');
        window.location.reload();
    }

    showApp() {
        document.getElementById('auth-view').classList.add('hidden');
        document.getElementById('app-view').classList.remove('hidden');
        this.updateProfileUI();
        this.navigate('dashboard');
    }

    navigate(view, el) {
        document.querySelectorAll('.content-view').forEach(v => v.classList.add('hidden'));
        document.getElementById(`view-${view}`).classList.remove('hidden');
        
        document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
        if(el) el.classList.add('active');
        else {
            const nav = document.querySelector(`.nav-item[onclick*="'${view}'"]`);
            if(nav) nav.classList.add('active');
        }

        document.getElementById('pageTitle').textContent = view.charAt(0).toUpperCase() + view.slice(1);
        if(view === 'dashboard') { this.updateStats(); this.renderCharts(); }
        if(view === 'tickets') { this.renderTicketList('all'); }
    }

    /* --- PROFILE --- */
    updateProfileUI() {
        const u = this.currentUser;
        if(!u) return;

        document.getElementById('userNameDisplay').textContent = u.name;
        document.getElementById('sidebarAvatar').src = u.avatar;
        document.getElementById('profileNameDisplay').textContent = u.name;
        document.getElementById('profileRoleDisplay').textContent = u.role;
        document.getElementById('profileImagePreview').src = u.avatar;
        document.getElementById('editName').value = u.name;
        document.getElementById('editRole').value = u.role;
    }

    saveProfile(e) {
        e.preventDefault();
        const newPass = document.getElementById('newPassword').value;
        const confirmPass = document.getElementById('confirmPassword').value;

        if(newPass) {
            if(newPass.length < 4) { alert("Password too short"); return; }
            if(newPass !== confirmPass) { alert("Passwords do not match"); return; }
            // In bypass mode, we just clear it, simulating a change
            document.getElementById('newPassword').value = "";
            document.getElementById('confirmPassword').value = "";
        }

        this.currentUser.name = document.getElementById('editName').value;
        this.currentUser.role = document.getElementById('editRole').value;

        const users = JSON.parse(localStorage.getItem('USERS_DB'));
        const index = users.findIndex(u => u.email === this.currentUser.email);
        users[index] = this.currentUser;
        localStorage.setItem('USERS_DB', JSON.stringify(users));
        
        this.updateProfileUI();
        this.showToast("Profile Updated");
    }

    handleImageUpload(input) {
        if (input.files && input.files[0]) {
            const reader = new FileReader();
            reader.onload = (e) => {
                this.currentUser.avatar = e.target.result;
                const users = JSON.parse(localStorage.getItem('USERS_DB'));
                const index = users.findIndex(u => u.email === this.currentUser.email);
                users[index] = this.currentUser;
                localStorage.setItem('USERS_DB', JSON.stringify(users));
                this.updateProfileUI();
            };
            reader.readAsDataURL(input.files[0]);
        }
    }

    /* --- TICKET LOGIC (DELETE ADDED) --- */
    filterTickets(type) {
        this.renderTicketList(type);
    }

    renderTicketList(filter) {
        const container = document.getElementById('ticketList');
        if(!container) return;
        container.innerHTML = '';
        
        let list = this.tickets;
        
        // Strict filtering
        if(filter === 'open') {
            list = list.filter(t => t.status === 'open');
        } else if(filter === 'critical') {
            list = list.filter(t => t.priority === 'high');
        }
        
        list.sort((a,b) => b.timestamp - a.timestamp);

        // Update Active Button
        document.querySelectorAll('.filter-chip').forEach(c => {
            c.classList.remove('active');
            if(c.getAttribute('onclick').includes(`'${filter}'`)) {
                c.classList.add('active');
            }
        });

        if(list.length === 0) {
            container.innerHTML = '<div style="padding:20px; text-align:center; color:#888;">No tickets found.</div>';
            return;
        }

        list.forEach(t => {
            const div = document.createElement('div');
            div.className = `ticket-item ${this.selectedTicket?.id === t.id ? 'active' : ''}`;
            div.onclick = () => this.selectTicket(t.id);
            div.innerHTML = `
                <div class="t-header"><strong>${t.customer}</strong><span class="t-badge t-${t.priority}">${t.priority}</span></div>
                <div style="font-size:0.9rem; margin-bottom:4px;">${t.subject}</div>
                <div style="font-size:0.8rem; color:#888;">${t.status.toUpperCase()}</div>
            `;
            container.appendChild(div);
        });
    }

    selectTicket(id) {
        this.selectedTicket = this.tickets.find(t => t.id === id);
        
        // Refresh list to show selection highlight
        const activeBtn = document.querySelector('.filter-chip.active');
        let currentFilter = 'all';
        if(activeBtn) {
            if(activeBtn.innerText === 'Open') currentFilter = 'open';
            if(activeBtn.innerText === 'Critical') currentFilter = 'critical';
        }
        this.renderTicketList(currentFilter);

        const t = this.selectedTicket;
        const view = document.getElementById('ticketDetailView');
        view.innerHTML = `
            <h2>${t.subject}</h2>
            <p style="color:#666; margin-bottom:1rem;">From: <strong>${t.contact}</strong> (${t.customer})</p>
            <div style="margin-bottom:1rem;">
                <span class="t-badge t-${t.priority}" style="font-size:0.8rem;">${t.priority}</span>
                <span style="font-size:0.8rem; color:#666; margin-left:10px;">${t.category}</span>
            </div>
            <div style="background:#f8fafc; padding:1.5rem; border-radius:8px; line-height:1.6; margin-bottom:1.5rem;">${t.message}</div>
            <div style="background:#eff6ff; padding:1rem; border-radius:8px; border:1px solid #bfdbfe;">
                <strong style="color:#1e40af"><i class="fas fa-robot"></i> AI Suggestion:</strong>
                <p style="margin-top:5px; color:#1e3a8a;">${this.getAI(t)}</p>
            </div>
            
            <!-- ACTIONS (RESOLVE & DELETE) -->
            <div style="margin-top:1.5rem; display:flex; gap:10px;">
                ${t.status === 'open' 
                    ? `<button class="btn-primary" onclick="app.resolve(${t.id})">Mark Resolved</button>` 
                    : `<button class="btn-secondary" disabled>✓ Resolved</button>`}
                
                <button class="btn-danger" onclick="app.deleteTicket(${t.id})">
                    <i class="fas fa-trash"></i> Delete
                </button>
            </div>
        `;
    }

    resolve(id) {
        const t = this.tickets.find(x => x.id === id);
        t.status = 'resolved';
        localStorage.setItem('TICKETS_DB', JSON.stringify(this.tickets));
        this.selectTicket(id);
        this.updateStats();
        this.showToast("Ticket Resolved");
    }

    // NEW DELETE FUNCTION
    deleteTicket(id) {
        if(confirm("Are you sure you want to delete this ticket?")) {
            this.tickets = this.tickets.filter(t => t.id !== id);
            localStorage.setItem('TICKETS_DB', JSON.stringify(this.tickets));
            
            // Clear view
            this.selectedTicket = null;
            document.getElementById('ticketDetailView').innerHTML = '<div style="text-align:center; margin-top:30%; color:#999;">Ticket Deleted</div>';
            
            // Refresh list
            const activeBtn = document.querySelector('.filter-chip.active');
            let currentFilter = 'all';
            if(activeBtn) {
                if(activeBtn.innerText === 'Open') currentFilter = 'open';
                if(activeBtn.innerText === 'Critical') currentFilter = 'critical';
            }
            this.renderTicketList(currentFilter);
            
            this.updateStats();
            this.showToast("Ticket Deleted");
        }
    }

    getAI(t) {
        if(t.sentiment === 'negative') return "Negative sentiment. Prioritize immediately.";
        return "Standard inquiry. General response recommended.";
    }

    updateStats() {
        document.getElementById('statTotal').innerText = this.tickets.length;
        document.getElementById('statOpen').innerText = this.tickets.filter(t => t.status === 'open').length;
        document.getElementById('statResolved').innerText = this.tickets.filter(t => t.status === 'resolved').length;
    }

    renderCharts() {
        if(this.charts.vol) this.charts.vol.destroy();
        if(this.charts.sent) this.charts.sent.destroy();

        const ctxVol = document.getElementById('volumeChart');
        if(ctxVol) this.charts.vol = new Chart(ctxVol, {
            type: 'bar',
            data: { labels:['M','T','W','T','F'], datasets:[{label:'Vol', data:[12,19,3,5,20], backgroundColor:'#0f172a'}] },
            options: { responsive:true, maintainAspectRatio:false }
        });

        const ctxSent = document.getElementById('sentimentChart');
        if(ctxSent) this.charts.sent = new Chart(ctxSent, {
            type: 'doughnut',
            data: { labels:['Pos','Neu','Neg'], datasets:[{data:[10,15,5], backgroundColor:['#10b981','#f59e0b','#ef4444']}] },
            options: { responsive:true, maintainAspectRatio:false }
        });
    }

    openModal(id) { document.getElementById(id).classList.remove('hidden'); }
    closeModal(id) { document.getElementById(id).classList.add('hidden'); }
    
    createNewTicket(e) {
        e.preventDefault();
        const t = {
            id: Date.now(),
            customer: document.getElementById('ntCustomer').value,
            contact: this.currentUser.name,
            subject: document.getElementById('ntSubject').value,
            message: document.getElementById('ntMessage').value,
            priority: document.getElementById('ntPriority').value,
            category: document.getElementById('ntCategory').value,
            status: "open",
            sentiment: "neutral",
            timestamp: Date.now()
        };
        this.tickets.unshift(t);
        localStorage.setItem('TICKETS_DB', JSON.stringify(this.tickets));
        this.closeModal('ticketModal');
        this.renderTicketList('all');
        this.showToast("Ticket Created");
        
        // Reset form
        document.getElementById('ntCustomer').value = '';
        document.getElementById('ntSubject').value = '';
        document.getElementById('ntMessage').value = '';
    }

    showToast(msg) {
        const t = document.getElementById('toast');
        t.textContent = msg;
        t.classList.remove('hidden');
        setTimeout(() => t.classList.add('hidden'), 3000);
    }
}
window.app = new IntelliServeApp();