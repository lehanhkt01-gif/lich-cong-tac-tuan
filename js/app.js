/**
 * BỘ ĐIỀU KHIỂN CHÍNH - MAIN APPLICATION CONTROLLER
 * Cổng thông tin điều hành - Quản lý lịch công tác tuần UBND Xã Ea Súp
 */

const App = {
    currentYear: 2026,
    currentWeek: 35,
    currentBloc: "all",
    searchQuery: "",
    activeTab: "schedule",
    currentSchedule: null,
    editingItemId: null,
    pendingAction: null,
    _shouldScrollToToday: true,

    // AI Extractor State
    aiSelectedFile: null,
    aiInputMode: "file",
    aiExtractedItems: [],
    aiTargetWeek: 35,
    aiTargetYear: 2026,

    init() {
        const savedWeek = sessionStorage.getItem("activeWeek") || localStorage.getItem("activeWeek");
        const savedYear = sessionStorage.getItem("activeYear") || localStorage.getItem("activeYear");
        if (savedWeek && savedYear) {
            this.currentWeek = parseInt(savedWeek, 10);
            this.currentYear = parseInt(savedYear, 10);
        } else {
            const currentInfo = StorageService.getCurrentWeekInfo(new Date());
            this.currentYear = currentInfo.year;
            this.currentWeek = currentInfo.weekNumber;
        }

        this.populateWeekOptions();
        this.loadCurrentSchedule();
        this.setupLiveClock();
        this.setupEventListeners();
        this.setupAuthUI();
        this.renderAll();

        // Chống browser tự động điền (autofill) tài khoản vào ô tìm kiếm làm trắng dữ liệu
        const searchInput = document.getElementById("searchInput");
        if (searchInput) {
            searchInput.value = "";
            this.searchQuery = "";
            // Quét kiểm tra liên tục trong 1 giây đầu sau khi tải trang để xóa autofill ngầm nếu user chưa focus
            [50, 150, 300, 600, 1000].forEach(delay => {
                setTimeout(() => {
                    if (document.activeElement !== searchInput && searchInput.value) {
                        searchInput.value = "";
                        if (this.searchQuery) {
                            this.searchQuery = "";
                            const btnClear = document.getElementById("btnClearSearch");
                            if (btnClear) btnClear.style.display = "none";
                            this.renderScheduleTable();
                        }
                    }
                }, delay);
            });
        }

        // Kiểm tra tham số URL mở modal sửa hoặc chuyển tuần
        const urlParams = new URLSearchParams(window.location.search);
        const editItemId = urlParams.get("editItem");
        if (editItemId) {
            setTimeout(() => this.openEditItemModal(editItemId), 400);
        }
    },

    populateWeekOptions() {
        const weekSelect = document.getElementById("weekSelect");
        if (weekSelect) {
            StorageService.populateWeekSelect(weekSelect, this.currentWeek, this.currentYear);
        }
        const yearSelect = document.getElementById("yearSelect");
        if (yearSelect) {
            yearSelect.value = this.currentYear;
        }
    },

    loadCurrentSchedule() {
        this.currentSchedule = StorageService.getScheduleByWeek(this.currentYear, this.currentWeek);
    },

    getMondayOfWeek(weekNo, year) {
        return StorageService.getMondayOfWeek(weekNo, year);
    },

    // Đồng hồ thời gian thực
    setupLiveClock() {
        const updateClock = () => {
            const now = new Date();
            const days = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
            const dayName = days[now.getDay()];
            const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            const dateStr = `${dayName}, ${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}`;
            
            const timeEl = document.getElementById("liveTime");
            const dateEl = document.getElementById("liveDate");
            if (timeEl) timeEl.textContent = timeStr;
            if (dateEl) dateEl.textContent = dateStr;
        };
        updateClock();
        setInterval(updateClock, 1000);
    },

    setupAuthUI() {
        this.updateUIPermissions();

        AuthService.onAuthChange((u) => {
            this.updateUIPermissions();
            this.renderAll();
        });
    },

    updateUIPermissions() {
        const user = AuthService.getCurrentUser();
        const isGuest = !user;
        const canEdit = AuthService.canEdit();
        const canDelete = AuthService.canDelete();
        const isViewer = AuthService.isViewer();
        const isAdmin = AuthService.isAdmin();

        const guestHeader = document.getElementById("guestHeaderGroup");
        const userProfile = document.getElementById("userProfileBadge");

        if (isGuest) {
            if (guestHeader) guestHeader.style.display = "flex";
            if (userProfile) userProfile.style.display = "none";
        } else {
            if (guestHeader) guestHeader.style.display = "none";
            if (userProfile) userProfile.style.display = "block";

            const avatarEl = document.getElementById("headerUserAvatar");
            const nameEl = document.getElementById("headerUserName");
            const roleEl = document.getElementById("headerUserRole");
            const dropName = document.getElementById("dropdownUserFullName");
            const dropEmail = document.getElementById("dropdownUserEmail");
            const dropRole = document.getElementById("dropdownUserRoleName");

            if (avatarEl) avatarEl.textContent = user.avatar || "👤";
            if (nameEl) nameEl.textContent = user.fullName;
            if (roleEl) roleEl.textContent = user.roleName;
            if (dropName) dropName.textContent = user.fullName;
            if (dropEmail) dropEmail.textContent = user.email || "";
            if (dropRole) dropRole.textContent = `● ${user.roleName}`;
        }

        // Ẩn hoàn toàn các nút Lập lịch mới, Thêm công tác khi ở Chế độ Khách (canEdit = false)
        document.querySelectorAll(".auth-require-edit").forEach(el => {
            el.style.display = canEdit ? "" : "none";
        });

        // Chỉ ẩn các mục cấu hình quản trị đặc thù
        document.querySelectorAll(".auth-require-admin").forEach(el => {
            el.style.display = isAdmin ? "" : "none";
        });

        document.querySelectorAll(".auth-require-login").forEach(el => {
            el.style.display = isGuest ? "none" : "inline-flex";
        });
    },

    setupEventListeners() {
        // Dropdown năm & tuần
        const yearSelect = document.getElementById("yearSelect");
        if (yearSelect) {
            yearSelect.addEventListener("change", (e) => {
                this.currentYear = parseInt(e.target.value, 10);
                sessionStorage.setItem("activeWeek", this.currentWeek);
                sessionStorage.setItem("activeYear", this.currentYear);
                this.populateWeekOptions();
                this.loadCurrentSchedule();
                this.renderAll();
            });
        }

        const weekSelect = document.getElementById("weekSelect");
        if (weekSelect) {
            weekSelect.addEventListener("change", (e) => {
                this.currentWeek = parseInt(e.target.value, 10);
                sessionStorage.setItem("activeWeek", this.currentWeek);
                sessionStorage.setItem("activeYear", this.currentYear);
                this.loadCurrentSchedule();
                this.renderAll();
            });
        }

        // Quick week nav
        document.getElementById("btnPrevWeek")?.addEventListener("click", () => {
            if (this.currentWeek > 1) {
                this.currentWeek--;
                sessionStorage.setItem("activeWeek", this.currentWeek);
                sessionStorage.setItem("activeYear", this.currentYear);
                this.populateWeekOptions();
                this.loadCurrentSchedule();
                this.renderAll();
            }
        });

        document.getElementById("btnNextWeek")?.addEventListener("click", () => {
            if (this.currentWeek < 52) {
                this.currentWeek++;
                sessionStorage.setItem("activeWeek", this.currentWeek);
                sessionStorage.setItem("activeYear", this.currentYear);
                this.populateWeekOptions();
                this.loadCurrentSchedule();
                this.renderAll();
            }
        });

        document.getElementById("btnCurrentWeek")?.addEventListener("click", () => {
            const currentInfo = StorageService.getCurrentWeekInfo(new Date());
            this.currentWeek = currentInfo.weekNumber;
            this.currentYear = currentInfo.year;
            sessionStorage.setItem("activeWeek", this.currentWeek);
            sessionStorage.setItem("activeYear", this.currentYear);
            this.populateWeekOptions();
            this.loadCurrentSchedule();
            this.renderAll();
        });

        // Search input (Tìm kiếm tức thì)
        const searchInputEl = document.getElementById("searchInput");
        searchInputEl?.addEventListener("input", (e) => {
            this.searchQuery = e.target.value.toLowerCase().trim();
            const btnClear = document.getElementById("btnClearSearch");
            if (btnClear) btnClear.style.display = this.searchQuery ? "block" : "none";
            this.renderScheduleTable();
        });

        // Navigation Tabs
        document.querySelectorAll(".nav-tab-item").forEach(tab => {
            tab.addEventListener("click", (e) => {
                const targetTab = tab.getAttribute("data-tab");
                if (targetTab) this.switchTab(targetTab);
            });
        });

        // Role menu toggle
        const profileBadge = document.getElementById("userProfileBadge");
        const roleMenu = document.getElementById("roleDropdownMenu");
        if (profileBadge && roleMenu) {
            profileBadge.addEventListener("click", (e) => {
                e.stopPropagation();
                roleMenu.classList.toggle("show");
            });

            document.addEventListener("click", () => {
                roleMenu.classList.remove("show");
            });
        }

        // Chọn vai trò
        document.querySelectorAll(".role-item").forEach(item => {
            item.addEventListener("click", () => {
                const uid = item.getAttribute("data-user-id");
                if (uid) {
                    AuthService.switchUserById(uid);
                    document.querySelectorAll(".role-item").forEach(i => i.classList.remove("active"));
                    item.classList.add("active");
                }
            });
        });

        // Bottom Actions
        document.getElementById("btnHistoryAudit")?.addEventListener("click", () => this.openAuditHistoryModal());
        document.getElementById("btnExportWord")?.addEventListener("click", () => this.exportScheduleWord());
        document.getElementById("btnExportPDF")?.addEventListener("click", () => ExportService.printSchedule());
        document.getElementById("btnNotifyEmail")?.addEventListener("click", () => this.openEmailModal());
        document.getElementById("btnSavePublish")?.addEventListener("click", () => this.handleSaveAndPublish());

        // Tạo mới lịch tuần modal
        document.getElementById("btnCreateNewWeek")?.addEventListener("click", () => {
            if (!AuthService.canEdit()) {
                this.openLoginModal("Vui lòng đăng nhập để lập lịch tuần mới!");
                return;
            }
            this.openCreateWeekModal();
        });

        // Lọc theo Khối công tác
        document.querySelectorAll(".bloc-pill-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                document.querySelectorAll(".bloc-pill-btn").forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                this.currentBloc = btn.getAttribute("data-bloc") || "all";
                this.renderScheduleTable();
            });
        });

        // Tìm kiếm & lọc danh bạ cán bộ
        document.getElementById("cadreSearchInput")?.addEventListener("input", () => this.renderCadresView());
        document.getElementById("cadreDeptFilter")?.addEventListener("change", () => this.renderCadresView());

        // Nút Bóc tách lịch AI
        document.getElementById("btnAIExtract")?.addEventListener("click", (e) => {
            e.preventDefault();
            this.openAIExtractModal();
        });

        // Lắng nghe sự kiện đồng bộ dữ liệu từ máy chủ
        window.addEventListener("schedules-synced", () => {
            this.populateWeekOptions();
            this.loadCurrentSchedule();
            this.renderAll();
        });
    },

    switchTab(tabName) {
        if (tabName === "settings" && !AuthService.canManageSettings()) {
            if (AuthService.isGuest()) {
                this.openLoginModal("Vui lòng đăng nhập với quyền Super Admin để truy cập Cài Đặt Hệ Thống!");
            } else {
                this.showToast("Chỉ Super Admin (Lãnh đạo đơn vị) mới có quyền truy cập Cài Đặt Hệ Thống!", "warning");
            }
            return;
        }

        this.activeTab = tabName;
        document.querySelectorAll(".nav-tab-item").forEach(t => t.classList.remove("active"));
        document.querySelector(`.nav-tab-item[data-tab="${tabName}"]`)?.classList.add("active");

        document.querySelectorAll(".view-section").forEach(s => s.classList.remove("active"));
        document.getElementById(`view_${tabName}`)?.classList.add("active");

        if (tabName === "dashboard") this.renderDashboard();
        if (tabName === "archive") this.renderArchiveView();
        if (tabName === "cadres") this.renderCadresView();
        if (tabName === "settings") this.renderSettingsView();
        if (tabName === "schedule") this.renderScheduleTable();
    },

    renderAll() {
        this.renderScheduleHeaderInfo();
        this.renderScheduleTable();
        if (this.activeTab === "dashboard") this.renderDashboard();
    },

    renderScheduleHeaderInfo() {
        const s = this.currentSchedule;
        if (!s) return;

        const titleEl = document.getElementById("scheduleBannerTitle");
        const datesEl = document.getElementById("scheduleBannerDates");
        const statusEl = document.getElementById("scheduleBannerStatus");

        if (titleEl) titleEl.textContent = s.title;
        if (datesEl) {
            const start = s.startDate.split('-').reverse().join('/');
            const end = s.endDate.split('-').reverse().join('/');
            datesEl.innerHTML = `<strong>Thời gian:</strong> Từ ngày ${start} đến ngày ${end} | <strong>Cập nhật lần cuối:</strong> ${s.lastUpdated || ''} bởi ${s.updatedBy || ''}`;
        }
        if (statusEl) {
            const isPub = s.status === "published";
            statusEl.className = `schedule-status-badge ${isPub ? 'status-published' : 'status-draft'}`;
            statusEl.innerHTML = isPub ? `✅ Đã Ban Hành Chính Thức` : `📝 Đang Dự Thảo`;
        }

        // Bottom bar
        const bottomInfo = document.querySelector(".bottom-info-left");
        if (bottomInfo) {
            const isPub = s.status === "published";
            bottomInfo.innerHTML = `
                <span style="font-weight: 700; color: var(--gov-primary);">XÃ EA SÚP</span>
                <span>• Lịch Tuần ${s.weekNumber}/${s.year}</span>
                <span class="schedule-status-badge ${isPub ? 'status-published' : 'status-draft'}">${isPub ? 'Chính Thức' : 'Dự Thảo'}</span>
            `;
        }

        // Print header & dates
        const printTitle = document.getElementById("printScheduleTitle");
        const printDates = document.getElementById("printScheduleDates");
        const printIssueDate = document.getElementById("printIssueDate");

        if (printTitle) {
            printTitle.textContent = `LỊCH CÔNG TÁC TUẦN THỨ ${s.weekNumber} NĂM ${s.year}`;
        }
        if (printDates) {
            const start = s.startDate.split('-').reverse().join('/');
            const end = s.endDate.split('-').reverse().join('/');
            printDates.textContent = `(Từ ngày ${start} đến ngày ${end})`;
        }
        if (printIssueDate) {
            const now = new Date();
            const day = String(now.getDate()).padStart(2, '0');
            const month = String(now.getMonth() + 1).padStart(2, '0');
            const year = now.getFullYear();
            printIssueDate.textContent = `Ea Súp, ngày ${day} tháng ${month} năm ${year}`;
        }
    },

    renderScheduleTable() {
        const tbody = document.getElementById("scheduleTableBody");
        if (!tbody) return;

        let s = this.currentSchedule;
        if (!s) {
            s = StorageService.getScheduleByWeek(this.currentYear, this.currentWeek);
            this.currentSchedule = s;
        }

        // Đảm bảo s luôn có startDate và items hợp lệ để vẽ đầy đủ các ngày trong tuần
        if (!s) {
            const monday = StorageService.getMondayOfWeek(this.currentWeek, this.currentYear);
            const sunday = StorageService.getSundayOfWeek(this.currentWeek, this.currentYear);
            const pad = (n) => String(n).padStart(2, '0');
            s = {
                year: this.currentYear,
                weekNumber: this.currentWeek,
                title: `Lịch công tác tuần ${this.currentWeek} năm ${this.currentYear}`,
                startDate: `${monday.getFullYear()}-${pad(monday.getMonth() + 1)}-${pad(monday.getDate())}`,
                endDate: `${sunday.getFullYear()}-${pad(sunday.getMonth() + 1)}-${pad(sunday.getDate())}`,
                status: "published",
                items: []
            };
            this.currentSchedule = s;
        }
        if (!Array.isArray(s.items)) {
            s.items = [];
        }

        // Lọc theo Khối & Tìm kiếm
        let filteredItems = s.items.filter(item => {
            const matchBloc = this.currentBloc === "all" || item.bloc === this.currentBloc;
            const matchSearch = !this.searchQuery || 
                (item.content && item.content.toLowerCase().includes(this.searchQuery)) ||
                (item.leader && item.leader.toLowerCase().includes(this.searchQuery)) ||
                (item.location && item.location.toLowerCase().includes(this.searchQuery)) ||
                (item.participants && item.participants.toLowerCase().includes(this.searchQuery));
            return matchBloc && matchSearch;
        });

        // Nhóm theo ngày (Thứ 2 đến Chủ nhật)
        const daysOrder = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"];
        const grouped = {};
        daysOrder.forEach(d => grouped[d] = []);

        filteredItems.forEach(item => {
            if (!grouped[item.dayOfWeek]) grouped[item.dayOfWeek] = [];
            grouped[item.dayOfWeek].push(item);
        });

        let html = "";
        const canEdit = AuthService.canEdit();
        const canDelete = AuthService.canDelete();

        daysOrder.forEach(dayName => {
            const dayItems = grouped[dayName];
            // Sắp xếp theo trình tự thời gian: sự kiện nào trước thì nằm trên
            dayItems.sort((a, b) => StorageService.compareTime(a.time, b.time));

            if (dayItems.length === 0 && (this.currentBloc !== "all" || this.searchQuery)) {
                return; // Khi đang lọc thì ẩn ngày không có kết quả
            }

            // Lấy ngày tháng từ item đầu tiên hoặc tính toán chính xác
            let fullDateIso = "";
            if (dayItems.length > 0 && dayItems[0].date) {
                fullDateIso = dayItems[0].date;
            } else if (s && s.startDate) {
                fullDateIso = StorageService.calculateDateForDay(s.startDate, dayName);
            }

            let dateStr = "";
            if (fullDateIso) {
                if (fullDateIso.includes('-')) {
                    const parts = fullDateIso.split('-');
                    if (parts.length === 3) {
                        dateStr = `${parts[2]}/${parts[1]}`;
                    }
                } else if (fullDateIso.includes('/')) {
                    const parts = fullDateIso.split('/');
                    dateStr = `${parts[0]}/${parts[1]}`;
                }
            }

            let isToday = this.checkIsToday(fullDateIso, dayName, s ? s.startDate : null, dateStr);

            // Thuộc tính style cho ngày hôm nay (Bảo đảm áp dụng 100% kể cả khi CSS bị cache trình duyệt)
            const todayRowStyle = isToday ? `style="background: linear-gradient(90deg, #BBF7D0 0%, #DCFCE7 40%, #F0FDF4 100%) !important; border-top: 2px solid #16A34A !important; border-bottom: 2px solid #4ADE80 !important;"` : '';
            const todayContentStyle = isToday ? `style="background: transparent !important; color: #14532D !important;"` : '';
            const todayNameStyle = isToday ? `style="color: #14532D !important; font-weight: 900 !important;"` : '';
            const todayDateStyle = isToday ? `style="color: #166534 !important; font-weight: 800 !important;"` : '';
            const todayCountStyle = isToday ? `style="background-color: #15803D !important; color: #FFFFFF !important;"` : '';

            // Header phân cách từng ngày (Tô vàng nền ngày hiện hành)
            html += `
                <tr class="day-divider-row ${isToday ? 'is-today-divider' : ''}" ${todayRowStyle}>
                    <td colspan="8" class="day-divider-content" ${todayContentStyle}>
                        <span class="day-name" ${todayNameStyle}>${dayName}</span>
                        ${dateStr ? `<span class="day-date" ${todayDateStyle}>(${dateStr})</span>` : ''}
                        ${isToday ? `<span class="badge-today-pill" style="background: linear-gradient(135deg, #EF4444 0%, #DC2626 100%); color: #FFFFFF !important; font-size: 11px; font-weight: 800; padding: 2.5px 8.5px; border-radius: 999px; margin-left: 8px; display: inline-flex; align-items: center; letter-spacing: 0.5px; vertical-align: middle; box-shadow: 0 1px 3px rgba(220, 38, 38, 0.3);">HÔM NAY</span>` : ''}
                        <span class="day-item-count" ${todayCountStyle}>${dayItems.length} cuộc họp/công việc</span>
                        ${canEdit ? `<button onclick="App.openEditItemModal(null, '${dayName}')" class="btn-action-icon" style="margin-left: 10px; width: auto; padding: 2px 8px; font-size: 11.5px; font-weight: bold;" title="Thêm việc cho ngày này">+ Thêm việc</button>` : ''}
                    </td>
                </tr>
            `;

            if (dayItems.length === 0) {
                html += `
                    <tr class="item-row ${isToday ? 'is-today-item' : ''}">
                        <td colspan="8" style="text-align: center; color: ${isToday ? '#166534' : '#94A3B8'}; font-style: italic; padding: 10px; ${isToday ? 'background-color: #F0FDF4;' : ''}">
                            (Không có lịch công tác)
                        </td>
                    </tr>
                `;
            } else {
                dayItems.forEach((item, idx) => {
                    const blocBadgeClass = this.getBlocBadgeClass(item.bloc);
                    const attachmentHTML = item.attachment ? `
                        <button class="btn-attachment-badge" onclick="App.previewAttachment('${item.id}', '${escapeHTML(item.attachment.name || '')}', '${escapeHTML(item.content)}')">
                            📄 ${escapeHTML(item.attachment.badge || item.attachment.name || 'Giấy mời')}
                        </button>
                    ` : `<span class="no-attachment-tag">—</span>`;

                    const todayColStyle = isToday ? `style="background-color: #DCFCE7 !important; border-right: 1px solid #86EFAC !important; border-left: 3px solid #16A34A !important;"` : '';
                    const todayPillStyle = isToday ? `style="background-color: #BBF7D0 !important; color: #14532D !important; border: 1.5px solid #16A34A !important; font-weight: 900 !important;"` : '';

                    html += `
                        <tr class="item-row ${isToday ? 'is-today-item' : ''}" data-item-id="${item.id}" ondblclick="App.openEditItemModal('${item.id}')" title="Nhấp đúp chuột để chỉnh sửa nhanh mục công tác này">
                            <td class="col-time-cell ${isToday ? 'is-today-time' : ''}" ${todayColStyle}>
                                <span class="time-pill ${isToday ? 'is-today-pill' : ''}" ${todayPillStyle}>${item.time}</span>
                            </td>
                            <td>
                                <span class="badge-bloc ${blocBadgeClass}">${item.bloc || 'UBND'}</span>
                            </td>
                            <td>
                                <div class="content-title">${escapeHTML(item.content)}</div>
                                <div class="content-location">📍 <strong>Địa điểm:</strong> ${escapeHTML(item.location)}</div>
                            </td>
                            <td class="col-leader-cell">
                                <div class="leader-name">👤 ${escapeHTML(item.leader)}</div>
                            </td>
                            <td class="col-participants-cell">
                                ${escapeHTML(item.participants)}
                            </td>
                            <td class="col-vehicle-cell">
                                🚗 ${escapeHTML(item.vehicle || 'Tự túc')}
                            </td>
                            <td class="col-attachment-cell">
                                ${attachmentHTML}
                            </td>
                            <td class="col-actions-cell">
                                <div class="action-buttons-group">
                                    <button class="btn-action-icon btn-view" title="Xem chi tiết cuộc họp" onclick="App.viewItemDetail('${item.id}')">👁️</button>
                                    <button class="btn-action-icon btn-edit" title="Chỉnh sửa công tác ${canEdit ? '' : '(Yêu cầu đăng nhập)'}" onclick="App.openEditItemModal('${item.id}')">✏️</button>
                                    <button class="btn-action-icon btn-duplicate" title="Nhân bản việc này ${canEdit ? '' : '(Yêu cầu đăng nhập)'}" onclick="App.duplicateItem('${item.id}')">📋</button>
                                    <button class="btn-action-icon btn-delete" title="Xóa công tác ${canDelete ? '' : '(Yêu cầu đăng nhập quản trị)'}" onclick="App.deleteItem('${item.id}')">🗑️</button>
                                </div>
                            </td>
                        </tr>
                    `;
                });
            }
        });

        // Nếu không có bất kỳ mục công tác nào khớp với bộ lọc, hiển thị thông báo rỗng thân thiện
        if (!html || html.trim() === "") {
            html = `
                <tr>
                    <td colspan="8" style="text-align: center; padding: 45px 16px; background: #FAFDFB;">
                        <div style="font-size: 36px; margin-bottom: 8px;">🔍</div>
                        <div style="font-size: 15.5px; font-weight: 700; color: #1E293B; margin-bottom: 6px;">
                            ${this.searchQuery ? `Không tìm thấy mục công tác nào khớp với từ khóa "${escapeHTML(this.searchQuery)}"` : 'Tuần này hiện chưa có lịch công tác hoặc khối được chọn không có dữ liệu'}
                        </div>
                        <div style="font-size: 13px; color: #64748B; margin-bottom: 16px;">
                            ${this.searchQuery ? 'Vui lòng kiểm tra lại từ khóa hoặc bấm nút bên dưới để khôi phục toàn bộ lịch tuần.' : 'Vui lòng bấm nút bên dưới để quay lại xem toàn bộ lịch công tác tuần.'}
                        </div>
                        <button type="button" onclick="App.resetToHome(event)" style="background: #1E3A8A; color: #FFFFFF; border: none; padding: 9px 20px; border-radius: 6px; font-size: 13.5px; font-weight: 700; cursor: pointer; box-shadow: 0 2px 6px rgba(30,58,138,0.25); display: inline-flex; align-items: center; gap: 6px;">
                            <span>🔄</span> Hiển Thị Lại Toàn Bộ Lịch Tuần
                        </button>
                    </td>
                </tr>
            `;
        }

        tbody.innerHTML = html;

        if (this._shouldScrollToToday && !this.searchQuery) {
            if (this.scrollToToday()) {
                this._shouldScrollToToday = false;
            }
        }
    },

    scrollToToday(smooth = true) {
        const todayEl = document.querySelector(".day-divider-row.is-today-divider");
        if (!todayEl) return false;
        requestAnimationFrame(() => {
            setTimeout(() => {
                todayEl.scrollIntoView({
                    behavior: smooth ? "smooth" : "auto",
                    block: "center",
                    inline: "nearest"
                });
            }, 120);
        });
        return true;
    },

    clearSearch() {
        const input = document.getElementById("searchInput");
        if (input) input.value = "";
        this.searchQuery = "";
        const btnClear = document.getElementById("btnClearSearch");
        if (btnClear) btnClear.style.display = "none";
        this.renderScheduleTable();
    },

    resetToHome(e) {
        if (e && typeof e.preventDefault === "function") {
            e.preventDefault();
        }
        try {
            this._shouldScrollToToday = true;
            // 1. Xóa từ khóa tìm kiếm
            this.clearSearch();

            // 2. Reset khối về "Tất cả khối"
            this.currentBloc = "all";
            document.querySelectorAll(".bloc-pill-btn").forEach(btn => {
                btn.classList.toggle("active", btn.getAttribute("data-bloc") === "all");
            });

            // 3. Chuyển về tab Lịch Công Tác Tuần (view_schedule)
            if (typeof this.switchTab === "function") {
                this.switchTab("schedule");
            }

            // Đảm bảo section view_schedule luôn luôn có class active
            document.querySelectorAll(".view-section").forEach(sec => sec.classList.remove("active"));
            const scheduleView = document.getElementById("view_schedule");
            if (scheduleView) scheduleView.classList.add("active");

            // Đảm bảo tab menu Lịch Công Tác Tuần có class active
            document.querySelectorAll(".nav-tab-item").forEach(t => t.classList.remove("active"));
            document.querySelector('.nav-tab-item[data-tab="schedule"]')?.classList.add("active");

            // 4. Reset về tuần hiện tại của hệ thống
            const currentInfo = StorageService.getCurrentWeekInfo(new Date());
            this.currentWeek = currentInfo.weekNumber;
            this.currentYear = currentInfo.year;
            sessionStorage.setItem("activeWeek", this.currentWeek);
            sessionStorage.setItem("activeYear", this.currentYear);

            // 5. Nạp lại và vẽ lại toàn bộ giao diện
            this.populateWeekOptions();
            this.loadCurrentSchedule();
            this.renderAll();

            // 6. Cuộn mượt lên đầu trang
            window.scrollTo({ top: 0, behavior: "smooth" });
        } catch (err) {
            console.error("Lỗi an toàn resetToHome:", err);
            // Fallback cưỡng chế kích hoạt giao diện nếu có lỗi bất ngờ
            const scheduleView = document.getElementById("view_schedule");
            if (scheduleView) scheduleView.classList.add("active");
            document.querySelector('.nav-tab-item[data-tab="schedule"]')?.classList.add("active");
        }
    },

    getBlocBadgeClass(bloc) {
        if (!bloc) return "badge-ubnd";
        if (bloc.includes("Đảng")) return "badge-danguy";
        if (bloc.includes("HĐND")) return "badge-hdnd";
        if (bloc.includes("MTTQ") || bloc.includes("Thường trực")) return "badge-mttq";
        if (bloc.includes("Khác") || bloc.includes("Đoàn thể")) return "badge-khac";
        return "badge-ubnd";
    },

    checkIsToday(dateIsoStr, dayName, startDateStr, dateStrDisplay) {
        const today = new Date();
        const currentYear = today.getFullYear();
        const currentMonth = today.getMonth() + 1;
        const currentDay = today.getDate();
        const todayIso = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(currentDay).padStart(2, '0')}`;
        const todayDayMonth = `${String(currentDay).padStart(2, '0')}/${String(currentMonth).padStart(2, '0')}`;

        // 1. So khớp trực tiếp YYYY-MM-DD
        if (dateIsoStr && dateIsoStr.trim() === todayIso) {
            return true;
        }

        // 2. So khớp trực tiếp chuỗi hiển thị DD/MM (ví dụ "21/10" hoặc "(21/10)")
        if (dateStrDisplay) {
            const cleanDisplay = dateStrDisplay.replace(/[()]/g, '').trim();
            if (cleanDisplay === todayDayMonth || cleanDisplay === `${currentDay}/${currentMonth}`) {
                return true;
            }
        }

        // 3. Trích xuất Ngày và Tháng từ chuỗi dateIsoStr (hỗ trợ YYYY-MM-DD, DD/MM/YYYY, DD/MM)
        if (dateIsoStr) {
            const trimmed = dateIsoStr.trim();
            if (trimmed.includes('-')) {
                const parts = trimmed.split('-');
                if (parts.length === 3) {
                    const itemM = parseInt(parts[1], 10);
                    const itemD = parseInt(parts[2], 10);
                    if (itemD === currentDay && itemM === currentMonth) {
                        return true;
                    }
                }
            } else if (trimmed.includes('/')) {
                const parts = trimmed.split('/');
                if (parts.length >= 2) {
                    const itemD = parseInt(parts[0], 10);
                    const itemM = parseInt(parts[1], 10);
                    if (itemD === currentDay && itemM === currentMonth) {
                        return true;
                    }
                }
            }
        }

        // 4. Tính toán từ ngày bắt đầu tuần (startDateStr) và thứ (dayName)
        if (startDateStr && dayName && typeof StorageService !== 'undefined' && StorageService.calculateDateForDay) {
            const calcIso = StorageService.calculateDateForDay(startDateStr, dayName);
            if (calcIso) {
                if (calcIso === todayIso) return true;
                const cp = calcIso.split('-');
                if (cp.length === 3) {
                    if (parseInt(cp[2], 10) === currentDay && parseInt(cp[1], 10) === currentMonth) {
                        return true;
                    }
                }
            }
        }

        // 5. So khớp Thứ trong tuần nếu hôm nay trùng với thứ đó (ví dụ "Thứ Tư")
        const vnDayNames = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
        const todayVnDay = vnDayNames[today.getDay()];
        if (dayName && dayName.trim().toLowerCase() === todayVnDay.toLowerCase()) {
            if (dateStrDisplay && dateStrDisplay.includes(String(currentDay))) {
                return true;
            }
        }

        return false;
    },

    // =========================================================================
    // ĐIỀU PHỐI THAO TÁC CHỈNH SỬA & HÀNH ĐỘNG PHÍA BÊN PHẢI (AUTH-GUARDED)
    // =========================================================================
    handleCreateItemClick() {
        if (!AuthService.canEdit()) {
            this.pendingAction = { type: 'create' };
            this.openLoginModal("Vui lòng đăng nhập tài khoản Quản trị để thêm mục công tác mới!");
            return;
        }
        this.openEditItemModal();
    },

    handleCreateNewWeekClick() {
        if (!AuthService.canEdit()) {
            this.pendingAction = { type: 'newWeek' };
            this.openLoginModal("Vui lòng đăng nhập tài khoản Quản trị để lập lịch tuần mới!");
            return;
        }
        this.openCreateWeekModal();
    },

    handleNotifyEmailClick() {
        if (!AuthService.canEdit()) {
            this.pendingAction = { type: 'email' };
            this.openLoginModal("Vui lòng đăng nhập tài khoản Quản trị để gửi email thông báo!");
            return;
        }
        this.openEmailModal();
    },

    handleSavePublishClick() {
        this.handleSaveAndPublish();
    },

    // =========================================================================
    // MODAL THÊM / SỬA MỤC CÔNG TÁC
    // =========================================================================
    openEditItemModal(itemId = null, prefillDay = null) {
        if (!AuthService.canEdit()) {
            this.pendingAction = { type: 'edit', itemId, prefillDay };
            this.openLoginModal("Vui lòng đăng nhập tài khoản Quản trị để thêm hoặc chỉnh sửa lịch công tác!");
            return;
        }

        if (!this.currentSchedule) {
            this.currentSchedule = StorageService.getScheduleByWeek(this.currentYear, this.currentWeek);
        }

        this.editingItemId = itemId;
        const modal = document.getElementById("modalEditItem");
        const modalTitle = document.getElementById("modalEditItemTitle");
        
        let item = {
            id: null,
            dayOfWeek: prefillDay || "Thứ Hai",
            date: "",
            time: "08h00",
            bloc: "UBND",
            content: "",
            location: "Hội trường lớn UBND xã",
            leader: "Đ/c Nguyễn Bá Bân - Chủ tịch UBND xã",
            participants: "Lãnh đạo UBND xã và các công chức chuyên môn liên quan.",
            vehicle: "Tự túc phương tiện",
            attachment: null
        };

        if (itemId && this.currentSchedule) {
            const found = (this.currentSchedule.items || []).find(i => i && i.id === itemId);
            if (found) {
                item = JSON.parse(JSON.stringify(found));
                this.originalItemState = JSON.parse(JSON.stringify(found));
            } else {
                this.originalItemState = null;
            }
            if (modalTitle) modalTitle.textContent = "✏️ Chỉnh sửa mục công tác";
        } else {
            this.originalItemState = null;
            if (modalTitle) modalTitle.textContent = "➕ Thêm mới mục công tác tuần";
        }

        // Điền form an toàn
        const setVal = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.value = (val !== undefined && val !== null) ? val : "";
        };

        setVal("formItemDay", item.dayOfWeek || "Thứ Hai");
        setVal("formItemTime", item.time || "08h00");
        setVal("formItemBloc", item.bloc || "UBND");
        setVal("formItemContent", item.content || "");
        setVal("formItemLocation", item.location || "Hội trường lớn UBND xã");
        setVal("formItemLeader", item.leader || "");
        setVal("formItemParticipants", item.participants || "");
        setVal("formItemVehicle", item.vehicle || "Tự túc phương tiện");
        setVal("formEditReason", itemId ? "Điều chỉnh thời gian/nội dung họp" : "Thêm mới cuộc họp");

        // Attachment box
        this.renderAttachmentUploadBox(item.attachment);

        if (modal) modal.classList.add("show");
    },

    renderAttachmentUploadBox(attachment) {
        const previewBox = document.getElementById("attachmentPreviewArea");
        if (!previewBox) return;

        if (attachment) {
            previewBox.innerHTML = `
                <div class="file-attached-preview">
                    <div>
                        <strong>📄 ${escapeHTML(attachment.name || attachment.badge || 'Tệp đã đính kèm')}</strong>
                        <div style="font-size: 11px; color: #64748B;">Giấy mời / Tài liệu phục vụ cuộc họp</div>
                    </div>
                    <button type="button" class="btn-action-icon btn-delete" onclick="App.removeCurrentAttachment()" title="Gỡ tệp">❌</button>
                </div>
            `;
            previewBox.setAttribute("data-attached", JSON.stringify(attachment));
        } else {
            previewBox.innerHTML = `
                <div class="file-upload-box" onclick="document.getElementById('fileUploadInput').click()">
                    <div style="font-size: 24px;">📁</div>
                    <div style="font-size: 13px; font-weight: 700; color: #0F4C81; margin-top: 4px;">Tải lên Giấy mời (PDF hoặc Ảnh)</div>
                    <div style="font-size: 11px; color: #64748B;">Hệ thống tự động chuẩn hóa tên tệp theo mã cuộc họp</div>
                </div>
            `;
            previewBox.removeAttribute("data-attached");
        }
    },

    async handleFileUpload(event) {
        const file = event.target.files[0];
        if (!file) return;

        const previewBox = document.getElementById("attachmentPreviewArea");
        if (previewBox) {
            previewBox.innerHTML = `
                <div style="padding: 16px; text-align: center; color: #2563EB; font-weight: 700;">
                    ⏳ Đang tải tệp "${escapeHTML(file.name)}" lên máy chủ...
                </div>
            `;
        }

        try {
            const attachmentObj = await StorageService.uploadAttachment(file);
            this.renderAttachmentUploadBox(attachmentObj);
            this.showToast(`Đã tải lên tệp: ${file.name}`, "success");
        } catch (e) {
            alert("Lỗi tải tệp: " + e.message);
            this.renderAttachmentUploadBox(null);
        }
    },

    removeCurrentAttachment() {
        this.renderAttachmentUploadBox(null);
    },

    saveItemFromModal() {
        try {
            if (!AuthService.canEdit()) {
                this.openLoginModal("Vui lòng đăng nhập tài khoản để thực hiện thao tác này!");
                return;
            }

            const getVal = (id) => {
                const el = document.getElementById(id);
                return el ? el.value.trim() : "";
            };

            const dayOfWeek = document.getElementById("formItemDay") ? document.getElementById("formItemDay").value : "Thứ Hai";
            const time = getVal("formItemTime");
            const bloc = document.getElementById("formItemBloc") ? document.getElementById("formItemBloc").value : "UBND";
            const content = getVal("formItemContent");
            const location = getVal("formItemLocation");
            const leader = getVal("formItemLeader");
            const participants = getVal("formItemParticipants");
            const vehicle = getVal("formItemVehicle") || "Tự túc phương tiện";
            const reason = getVal("formEditReason") || (this.editingItemId ? "Điều chỉnh thời gian/nội dung họp" : "Thêm mới cuộc họp");

            if (!time || !content || !location || !leader) {
                alert("Vui lòng điền đầy đủ các thông tin bắt buộc: Giờ họp, Nội dung công tác, Địa điểm và Lãnh đạo dự/chủ trì!");
                return;
            }

            // Đảm bảo có currentSchedule
            if (!this.currentSchedule) {
                this.currentSchedule = StorageService.getScheduleByWeek(this.currentYear, this.currentWeek);
            }
            if (!this.currentSchedule) {
                const all = StorageService.getAllSchedules();
                if (all && all.length > 0) {
                    this.currentSchedule = all[0];
                } else {
                    this.currentSchedule = StorageService.createWeekSchedule(this.currentWeek || 37, this.currentYear || 2026);
                }
            }

            const previewBox = document.getElementById("attachmentPreviewArea");
            let attachment = null;
            if (previewBox && previewBox.hasAttribute("data-attached")) {
                try {
                    const rawAttr = previewBox.getAttribute("data-attached");
                    if (rawAttr) {
                        attachment = JSON.parse(rawAttr);
                    }
                } catch (e) {
                    console.warn("Lỗi đọc tệp đính kèm:", e);
                }
            }

            if (attachment && typeof attachment === 'object') {
                if (attachment.dataUrl) delete attachment.dataUrl;
                if (attachment.url && typeof attachment.url === 'string' && attachment.url.startsWith("data:") && attachment.url.length > 30000) {
                    attachment.url = "";
                }
            }

            const itemData = {
                id: this.editingItemId || null,
                dayOfWeek,
                time,
                bloc,
                content,
                location,
                leader,
                participants,
                vehicle,
                attachment
            };

            const scheduleId = this.currentSchedule ? this.currentSchedule.id : null;
            const result = StorageService.saveScheduleItem(scheduleId, itemData);

            if (result && result.schedule) {
                this.currentSchedule = result.schedule;

                // Ghi nhật ký Audit Trail an toàn
                try {
                    const action = this.editingItemId ? "UPDATE" : "CREATE";
                    AuditService.logItemChange(result.schedule, action, this.originalItemState, result.newItem || itemData, reason);
                } catch (auditErr) {
                    console.warn("Lỗi ghi audit trail (không chặn lưu):", auditErr);
                }

                // Đóng modal
                this.closeModal("modalEditItem");

                // Lưu thông tin toast flash
                sessionStorage.setItem("activeWeek", this.currentWeek || result.schedule.weekNumber);
                sessionStorage.setItem("activeYear", this.currentYear || result.schedule.year);
                sessionStorage.setItem("flashToast", JSON.stringify({
                    message: this.editingItemId ? "Đã cập nhật mục công tác và ghi vết sửa thành công!" : "Đã thêm mục công tác mới vào lịch tuần thành công!",
                    type: "success"
                }));

                // Tự động tải lại trang hiện hành
                window.location.reload();
            } else {
                alert("Không thể lưu mục công tác vào cơ sở dữ liệu. Vui lòng thử lại!");
            }
        } catch (err) {
            console.error("Lỗi khi lưu mục công tác:", err);
            alert("Có lỗi xảy ra khi lưu: " + err.message);
        }
    },

    duplicateItem(itemId) {
        try {
            if (!AuthService.canEdit()) {
                this.pendingAction = { type: 'duplicate', itemId };
                this.openLoginModal("Vui lòng đăng nhập tài khoản Quản trị để nhân bản mục công tác!");
                return;
            }

            if (!this.currentSchedule) {
                this.currentSchedule = StorageService.getScheduleByWeek(this.currentYear, this.currentWeek);
            }
            if (!this.currentSchedule || !this.currentSchedule.items) return;

            const item = this.currentSchedule.items.find(i => i && i.id === itemId);
            if (!item) return;

            const copy = JSON.parse(JSON.stringify(item));
            copy.id = null;
            copy.content = "[Nhân bản] " + copy.content;

            const result = StorageService.saveScheduleItem(this.currentSchedule.id, copy);
            if (result && result.schedule) {
                this.currentSchedule = result.schedule;
                try {
                    AuditService.logItemChange(result.schedule, "CREATE", null, result.newItem, "Nhân bản từ mục trước");
                } catch (e) {}

                sessionStorage.setItem("activeWeek", this.currentWeek || result.schedule.weekNumber);
                sessionStorage.setItem("activeYear", this.currentYear || result.schedule.year);
                sessionStorage.setItem("flashToast", JSON.stringify({
                    message: "Đã nhân bản mục công tác thành công!",
                    type: "success"
                }));
                window.location.reload();
            }
        } catch (err) {
            console.error("Lỗi duplicateItem:", err);
            alert("Lỗi nhân bản: " + err.message);
        }
    },

    deleteItem(itemId) {
        try {
            if (!AuthService.canDelete()) {
                this.pendingAction = { type: 'delete', itemId };
                this.openLoginModal("Chỉ Quản trị viên (Lãnh đạo đơn vị) mới có quyền xóa mục công tác. Vui lòng đăng nhập!");
                return;
            }

            if (!confirm("Bạn có chắc chắn muốn xóa mục công tác này khỏi lịch tuần?")) return;

            if (!this.currentSchedule) {
                this.currentSchedule = StorageService.getScheduleByWeek(this.currentYear, this.currentWeek);
            }
            if (!this.currentSchedule) return;

            const result = StorageService.deleteScheduleItem(this.currentSchedule.id, itemId);
            if (result && result.schedule) {
                this.currentSchedule = result.schedule;
                try {
                    AuditService.logItemChange(result.schedule, "DELETE", result.deletedItem, null, "Xóa theo yêu cầu điều chỉnh lịch");
                } catch (e) {}

                sessionStorage.setItem("activeWeek", this.currentWeek || result.schedule.weekNumber);
                sessionStorage.setItem("activeYear", this.currentYear || result.schedule.year);
                sessionStorage.setItem("flashToast", JSON.stringify({
                    message: "Đã xóa mục công tác khỏi lịch tuần!",
                    type: "success"
                }));
                window.location.reload();
            }
        } catch (err) {
            console.error("Lỗi deleteItem:", err);
            alert("Lỗi khi xóa: " + err.message);
        }
    },

    viewItemDetail(itemId) {
        const item = this.currentSchedule.items.find(i => i.id === itemId);
        if (!item) return;

        const contentEl = document.getElementById("viewDetailContent");
        if (!contentEl) return;

        contentEl.innerHTML = `
            <div style="display: flex; flex-direction: column; gap: 14px;">
                <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #E2E8F0; padding-bottom: 10px;">
                    <div>
                        <span class="badge-bloc ${this.getBlocBadgeClass(item.bloc)}">${item.bloc}</span>
                        <strong style="margin-left: 8px; font-size: 15px; color: #0F4C81;">${item.dayOfWeek} (${item.time})</strong>
                    </div>
                    <div>📍 ${escapeHTML(item.location)}</div>
                </div>

                <div>
                    <div style="font-size: 13px; color: #64748B;">Nội dung công tác:</div>
                    <div style="font-size: 15px; font-weight: 700; color: #1E293B; margin-top: 2px;">${escapeHTML(item.content)}</div>
                </div>

                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: #F8FAFC; padding: 12px; border-radius: 8px;">
                    <div>
                        <div style="font-size: 12px; color: #64748B;">Lãnh đạo chủ trì / Tham gia:</div>
                        <div style="font-size: 13.5px; font-weight: 600; color: #0F4C81; margin-top: 2px;">👤 ${escapeHTML(item.leader)}</div>
                    </div>
                    <div>
                        <div style="font-size: 12px; color: #64748B;">Phương tiện:</div>
                        <div style="font-size: 13.5px; font-weight: 600; color: #334155; margin-top: 2px;">🚗 ${escapeHTML(item.vehicle || 'Tự túc')}</div>
                    </div>
                </div>

                <div>
                    <div style="font-size: 12px; color: #64748B;">Thành phần tham dự / Đơn vị chuẩn bị:</div>
                    <div style="font-size: 13.5px; color: #1E293B; margin-top: 2px;">👥 ${escapeHTML(item.participants || 'Cán bộ liên quan')}</div>
                </div>

                ${item.attachment ? `
                    <div style="background: #F0FDF4; border: 1px solid #BBF7D0; padding: 12px 16px; border-radius: 8px; display: flex; align-items: center; justify-content: space-between;">
                        <div>
                            <div style="font-weight: bold; color: #166534;">📄 ${escapeHTML(item.attachment.name || 'Giấy mời họp')}</div>
                            <div style="font-size: 11px; color: #475569;">Dung lượng: ${item.attachment.size || '340 KB'} | Người tải: ${item.attachment.uploader || 'Văn phòng'}</div>
                        </div>
                        <button class="btn-primary-create" style="padding: 6px 14px; font-size: 12px;" onclick="App.previewAttachment('${item.id}', '${escapeHTML(item.attachment.name)}', '${escapeHTML(item.content)}')">👁️ Xem Giấy Mời</button>
                    </div>
                ` : ''}
            </div>
        `;

        const actionArea = document.getElementById("viewDetailActionButtons");
        if (actionArea) {
            const canEdit = AuthService.canEdit();
            const canDelete = AuthService.canDelete();
            actionArea.innerHTML = `
                ${canEdit ? `<button type="button" class="btn-primary-create" style="padding: 7px 14px; font-size: 13px;" onclick="App.closeModal('modalViewItemDetail'); App.openEditItemModal('${item.id}');">✏️ Chỉnh Sửa</button>` : ''}
                ${canEdit ? `<button type="button" class="btn-bottom" style="padding: 7px 14px; font-size: 13px; background: #F0FDF4; color: #15803D; border: 1px solid #86EFAC;" onclick="App.closeModal('modalViewItemDetail'); App.duplicateItem('${item.id}');">📋 Nhân Bản</button>` : ''}
                ${canDelete ? `<button type="button" class="btn-bottom" style="padding: 7px 14px; font-size: 13px; background: #FEF2F2; color: #DC2626; border: 1px solid #FECACA;" onclick="App.closeModal('modalViewItemDetail'); App.deleteItem('${item.id}');">🗑️ Xóa</button>` : ''}
            `;
        }

        this.openModal("modalViewItemDetail");
    },

    // =========================================================================
    // MODAL AUDIT TRAIL (LỊCH SỬ SỬA & SO SÁNH DIFF ĐỎ/XANH)
    // =========================================================================
    openAuditHistoryModal() {
        const modal = document.getElementById("modalAuditHistory");
        const listEl = document.getElementById("auditLogListArea");
        const logs = AuditService.getLogsForWeek(this.currentSchedule.id);

        if (logs.length === 0) {
            listEl.innerHTML = `<div style="text-align: center; padding: 30px; color: #64748B;">Chưa có lịch sử sửa đổi nào cho Tuần ${this.currentWeek}/${this.currentYear}.</div>`;
        } else {
            let html = "";
            logs.forEach(log => {
                const diffTableHTML = AuditService.renderDiffHTML(log.changes);
                html += `
                    <div class="audit-log-item">
                        <div class="audit-log-header">
                            <div>
                                <span class="audit-editor-info">👤 ${escapeHTML(log.editorName)}</span>
                                <span style="margin-left: 8px; font-size: 12px; font-weight: 700; color: #0F4C81;">[${log.actionTitle}]</span>
                            </div>
                            <div class="audit-timestamp">🕒 ${log.timestamp}</div>
                        </div>
                        <div style="padding: 8px 16px; font-size: 12px; color: #64748B; background: #FAF5FF; border-bottom: 1px solid #E2E8F0;">
                            <strong>Lý do điều chỉnh:</strong> ${escapeHTML(log.reason || 'Cập nhật định kỳ')}
                        </div>
                        ${diffTableHTML}
                    </div>
                `;
            });
            listEl.innerHTML = html;
        }

        this.openModal("modalAuditHistory");
    },

    // =========================================================================
    // PREVIEW & TẢI GIẤY MỜI / TỆP ĐÍNH KÈM
    // =========================================================================
    previewAttachment(docId, docName, meetingTitle) {
        const titleEl = document.getElementById("docPreviewTitle");
        const bodyEl = document.getElementById("docPreviewBody");
        const btnDownload = document.getElementById("btnDocDownload");
        const btnOpenTab = document.getElementById("btnDocOpenTab");
        const org = StorageService.getOrganization();

        let targetAttachment = null;
        let foundContent = meetingTitle || "";
        if (this.currentSchedule && this.currentSchedule.items) {
            const foundItem = this.currentSchedule.items.find(i => 
                (i.attachment && (i.attachment.id === docId || i.attachment.name === docName)) || i.id === docId
            );
            if (foundItem) {
                targetAttachment = foundItem.attachment;
                foundContent = foundItem.content;
            }
        }

        const realDocName = (targetAttachment && targetAttachment.name) || docName || 'Giay_Moi_Hop.pdf';
        const fileUrl = (targetAttachment && (targetAttachment.url || targetAttachment.dataUrl)) || '';
        const fileSize = (targetAttachment && targetAttachment.size) || 'Đính kèm';
        const uploader = (targetAttachment && targetAttachment.uploader) || 'Văn phòng HĐND & UBND xã';
        const isImage = /\.(png|jpe?g|gif|webp)$/i.test(realDocName) || (targetAttachment && targetAttachment.type && targetAttachment.type.startsWith('image/'));
        const isPdf = /\.pdf$/i.test(realDocName) || (targetAttachment && targetAttachment.type === 'application/pdf');

        if (titleEl) titleEl.innerHTML = `<span>📄</span> ${escapeHTML(realDocName)}`;

        if (btnDownload) {
            btnDownload.href = fileUrl || '#';
            btnDownload.setAttribute('download', realDocName);
            btnDownload.onclick = (e) => {
                if (!fileUrl) {
                    e.preventDefault();
                    this.showToast("Tệp được lưu trữ trực tuyến theo giấy mời hành chính.", "info");
                }
            };
        }

        if (btnOpenTab) {
            if (fileUrl) {
                btnOpenTab.style.display = 'inline-flex';
                btnOpenTab.href = fileUrl;
            } else {
                btnOpenTab.style.display = 'none';
            }
        }

        if (bodyEl) {
            if (fileUrl && isImage) {
                bodyEl.innerHTML = `
                    <div style="text-align: center; padding: 10px;">
                        <div style="margin-bottom: 12px; font-size: 13px; color: #475569;">
                            <strong>📄 Tệp gốc:</strong> ${escapeHTML(realDocName)} (${fileSize}) • <strong>Đưa lên bởi:</strong> ${escapeHTML(uploader)}
                        </div>
                        <img src="${fileUrl}" alt="${escapeHTML(realDocName)}" style="max-width: 100%; max-height: 600px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); border: 1px solid #CBD5E1;">
                    </div>
                `;
            } else if (fileUrl && isPdf) {
                bodyEl.innerHTML = `
                    <div style="text-align: center;">
                        <div style="margin-bottom: 10px; font-size: 13px; color: #475569;">
                            <strong>📄 Tệp PDF:</strong> ${escapeHTML(realDocName)} (${fileSize}) • <strong>Đưa lên bởi:</strong> ${escapeHTML(uploader)}
                        </div>
                        <iframe src="${fileUrl}" style="width: 100%; height: 560px; border: 1px solid #CBD5E1; border-radius: 6px; background: #fff;"></iframe>
                    </div>
                `;
            } else if (fileUrl) {
                bodyEl.innerHTML = `
                    <div style="background: #FFFFFF; border: 1px solid #CBD5E1; border-radius: 8px; box-shadow: 0 4px 6px rgba(0,0,0,0.05); padding: 40px 20px; text-align: center; max-width: 550px; margin: 20px auto;">
                        <div style="font-size: 52px; margin-bottom: 12px;">📁</div>
                        <div style="font-size: 17px; font-weight: 700; color: #0F4C81;">${escapeHTML(realDocName)}</div>
                        <div style="font-size: 13px; color: #64748B; margin: 8px 0 24px 0;">
                            Dung lượng: ${fileSize} • Đưa lên bởi: ${escapeHTML(uploader)}
                        </div>
                        <a href="${fileUrl}" download="${escapeHTML(realDocName)}" class="btn-bottom btn-save-publish" style="text-decoration: none; padding: 12px 28px; font-size: 14px; font-weight: 700; background: #16A34A; display: inline-flex; align-items: center; gap: 8px;">
                            📥 TẢI VỀ MÁY ĐỂ XEM VĂN BẢN
                        </a>
                    </div>
                `;
            } else {
                bodyEl.innerHTML = `
                    <div style="background: #FFFFFF; border: 1px solid #CBD5E1; box-shadow: 0 4px 6px rgba(0,0,0,0.05); padding: 30px; max-width: 700px; margin: 0 auto; font-family: 'Times New Roman', serif;">
                        <table width="100%" style="border-collapse: collapse; margin-bottom: 20px;">
                            <tr>
                                <td width="45%" style="text-align: center; vertical-align: top; font-size: 12pt;">
                                    <div>${org.province}</div>
                                    <div style="font-weight: bold;">${org.fullName}</div>
                                    <div style="border-bottom: 1px solid black; width: 40%; margin: 2px auto 4px auto;"></div>
                                    <div>Số: 89/GM-UBND</div>
                                </td>
                                <td width="55%" style="text-align: center; vertical-align: top; font-size: 12pt;">
                                    <div style="font-weight: bold;">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                                    <div style="font-weight: bold;">Độc lập - Tự do - Hạnh phúc</div>
                                    <div style="border-bottom: 1px solid black; width: 50%; margin: 2px auto 4px auto;"></div>
                                    <div style="font-style: italic;">Ea Súp, ngày 31 tháng 08 năm 2026</div>
                                </td>
                            </tr>
                        </table>
                        <div style="text-align: center; margin: 24px 0;">
                            <div style="font-size: 16pt; font-weight: bold; text-transform: uppercase;">GIẤY MỜI</div>
                            <div style="font-size: 13pt; font-weight: bold; margin-top: 6px;">V/v ${escapeHTML(foundContent)}</div>
                        </div>
                        <div style="font-size: 13pt; line-height: 1.6; text-align: justify;">
                            <p style="text-indent: 20px; margin-bottom: 10px;">
                                Ủy ban nhân dân xã Ea Súp trân trọng kính mời các đồng chí tham dự phiên họp với các nội dung sau:
                            </p>
                            <p style="margin-left: 20px; margin-bottom: 8px;">
                                <strong>1. Nội dung:</strong> ${escapeHTML(foundContent)}
                            </p>
                            <p style="margin-left: 20px; margin-bottom: 8px;">
                                <strong>2. Thời gian & Địa điểm:</strong> Theo lịch công tác tuần đã công bố trên Cổng điều hành.
                            </p>
                            <p style="text-indent: 20px; margin-top: 14px;">
                                Đề nghị các đại biểu tham dự đúng giờ, chuẩn bị đầy đủ báo cáo, tài liệu để cuộc họp đạt kết quả tốt./.
                            </p>
                        </div>
                    </div>
                `;
            }
        }

        this.openModal("modalDocPreview");
    },

    // =========================================================================
    // MODAL GỬI EMAIL THÔNG BÁO TỰ ĐỘNG
    // =========================================================================
    openEmailModal() {
        const cadres = StorageService.getCadres();
        const listEl = document.getElementById("emailCadresListArea");
        const previewIframe = document.getElementById("emailPreviewFrame");

        // Render checklist cán bộ nhận mail
        let checklistHTML = "";
        cadres.forEach(cadre => {
            checklistHTML += `
                <label style="display: flex; align-items: center; gap: 8px; padding: 6px 10px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 6px; font-size: 12.5px; cursor: pointer;">
                    <input type="checkbox" name="cadreEmail" value="${cadre.email}" checked style="cursor: pointer;">
                    <div>
                        <strong style="color: #0F172A;">${escapeHTML(cadre.fullName)}</strong> 
                        <span style="color: #64748B;">(${cadre.position})</span>
                        <div style="font-size: 11px; color: #2563EB;">${cadre.email}</div>
                    </div>
                </label>
            `;
        });
        if (listEl) listEl.innerHTML = checklistHTML;

        // Render xem trước nội dung email
        const emailData = EmailService.generateEmailTemplate(this.currentSchedule);
        if (previewIframe) {
            previewIframe.srcdoc = emailData.body;
        }

        this.openModal("modalEmailNotification");
    },

    sendEmailNotificationNow() {
        const checkedBoxes = document.querySelectorAll("input[name='cadreEmail']:checked");
        const selectedEmails = Array.from(checkedBoxes).map(cb => cb.value);

        if (selectedEmails.length === 0) {
            alert("Vui lòng chọn ít nhất 01 cán bộ nhận email thông báo!");
            return;
        }

        const note = document.getElementById("emailCustomNote")?.value || "";
        const result = EmailService.sendNotification(this.currentSchedule, selectedEmails, note);

        if (result.success) {
            this.closeModal("modalEmailNotification");
            this.showToast(`Đã tự động gửi email thông báo lịch tuần đến ${selectedEmails.length} hòm thư công vụ!`, "success");
        }
    },

    // =========================================================================
    // MODAL TẠO MỚI LỊCH TUẦN & SAO CHÉP TỪ TUẦN TRƯỚC
    // =========================================================================
    openCreateWeekModal() {
        const nextWeek = this.currentWeek + 1;
        document.getElementById("createWeekNumber").value = nextWeek;
        document.getElementById("createWeekYear").value = this.currentYear;
        this.openModal("modalCreateWeek");
    },

    executeCreateWeek() {
        const weekNo = parseInt(document.getElementById("createWeekNumber").value);
        const year = parseInt(document.getElementById("createWeekYear").value);
        const copyFromPrev = document.getElementById("checkCopyFromPrev").checked;

        const startMonday = StorageService.getMondayOfWeek(weekNo, year);
        const endSunday = StorageService.getSundayOfWeek(weekNo, year);
        const pad = (n) => String(n).padStart(2, '0');
        const startIso = `${startMonday.getFullYear()}-${pad(startMonday.getMonth() + 1)}-${pad(startMonday.getDate())}`;
        const endIso = `${endSunday.getFullYear()}-${pad(endSunday.getMonth() + 1)}-${pad(endSunday.getDate())}`;

        let initialItems = [];

        if (copyFromPrev) {
            // Lấy từ tuần hiện tại
            const prevSchedule = this.currentSchedule;
            if (prevSchedule && prevSchedule.items) {
                initialItems = prevSchedule.items.map(item => {
                    const cloned = JSON.parse(JSON.stringify(item));
                    cloned.id = "item_" + Math.random().toString(36).substr(2, 9);
                    cloned.attachment = null; // Gỡ giấy mời cũ
                    if (cloned.dayOfWeek) {
                        cloned.date = StorageService.calculateDateForDay(startIso, cloned.dayOfWeek);
                    }
                    return cloned;
                });
            }
        }

        const newSched = {
            id: `sched_${year}_w${weekNo}`,
            year: year,
            weekNumber: weekNo,
            title: `Lịch công tác tuần ${weekNo} năm ${year}`,
            startDate: startIso,
            endDate: endIso,
            status: "draft",
            lastUpdated: new Date().toISOString().replace('T', ' ').substring(0, 16),
            updatedBy: (AuthService.getCurrentUser() ? AuthService.getCurrentUser().fullName : "Hà Tường Vi"),
            approvedBy: "Nguyễn Bá Bân (Chủ tịch UBND xã)",
            note: copyFromPrev ? `Đã sao chép ${initialItems.length} mục công tác từ Tuần ${this.currentWeek}.` : "Tạo mới tuần công tác.",
            items: initialItems
        };

        StorageService.saveSchedule(newSched);
        this.currentYear = year;
        this.currentWeek = weekNo;
        
        const yearSelect = document.getElementById("yearSelect");
        const weekSelect = document.getElementById("weekSelect");
        if (yearSelect) yearSelect.value = year;
        if (weekSelect) weekSelect.value = weekNo;

        this.loadCurrentSchedule();
        this.renderAll();
        this.closeModal("modalCreateWeek");
        this.showToast(`Đã tạo thành công Lịch công tác Tuần ${weekNo}/${year}!`, "success");
    },

    // =========================================================================
    // LƯU & XUẤT BẢN LỊCH TUẦN
    // =========================================================================
    handleSaveAndPublish() {
        if (!AuthService.canPublish()) {
            this.pendingAction = { type: 'publish' };
            this.openLoginModal("Chỉ Lãnh đạo hoặc Chánh/Phó Văn phòng mới có quyền duyệt xuất bản lịch. Vui lòng đăng nhập!");
            return;
        }

        this.currentSchedule.status = "published";
        this.currentSchedule.lastUpdated = new Date().toISOString().replace('T', ' ').substring(0, 16);
        this.currentSchedule.updatedBy = (AuthService.getCurrentUser() ? AuthService.getCurrentUser().fullName : "Hà Tường Vi");
        
        StorageService.saveSchedule(this.currentSchedule);
        this.renderScheduleHeaderInfo();
        this.showToast("Đã duyệt và XUẤT BẢN chính thức Lịch công tác Tuần!", "success");

        // Gợi ý gửi email
        setTimeout(() => {
            if (confirm("Lịch tuần đã được xuất bản chính thức. Bạn có muốn kích hoạt gửi EMAIL THÔNG BÁO ngay đến toàn thể cán bộ không?")) {
                this.openEmailModal();
            }
        }, 300);
    },

    // =========================================================================
    // VIEW DASHBOARD & STATS
    // =========================================================================
    renderDashboard() {
        const s = this.currentSchedule;
        if (!s) return;

        const totalItems = (s.items || []).length;
        const totalWithDocs = (s.items || []).filter(i => !!i.attachment).length;
        const totalCadres = StorageService.getCadres().length;
        const totalAudits = StorageService.getAuditLogs().length;

        document.getElementById("statTotalMeetings").textContent = totalItems;
        document.getElementById("statTotalDocs").textContent = totalWithDocs;
        document.getElementById("statTotalCadres").textContent = totalCadres;
        document.getElementById("statTotalAudits").textContent = totalAudits;

        // Today meetings preview
        const todayMeetingsList = document.getElementById("dashboardTodayMeetings");
        if (todayMeetingsList) {
            const todayItems = (s.items || []).slice(0, 4);
            if (todayItems.length === 0) {
                todayMeetingsList.innerHTML = `<div style="color: #64748B; font-size: 13px;">Không có cuộc họp nào hôm nay.</div>`;
            } else {
                let html = "";
                todayItems.forEach(item => {
                    html += `
                        <div style="padding: 10px 14px; background: #F8FAFC; border-radius: 6px; border: 1px solid #E2E8F0; margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between;">
                            <div>
                                <span class="time-pill">${item.time}</span>
                                <strong style="margin-left: 8px; color: #0F172A;">${escapeHTML(item.content)}</strong>
                                <div style="font-size: 12px; color: #64748B; margin-top: 2px;">📍 ${escapeHTML(item.location)} | 👤 ${escapeHTML(item.leader)}</div>
                            </div>
                            <span class="badge-bloc ${this.getBlocBadgeClass(item.bloc)}">${item.bloc}</span>
                        </div>
                    `;
                });
                todayMeetingsList.innerHTML = html;
            }
        }
    },

    // =========================================================================
    // VIEW ARCHIVE (LƯU TRỮ)
    // =========================================================================
    renderArchiveView() {
        const listEl = document.getElementById("archiveWeeksList");
        const schedules = StorageService.getAllSchedules();

        if (!listEl) return;

        let html = "";
        schedules.forEach(sched => {
            html += `
                <div style="background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 8px; padding: 16px; margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between;">
                    <div>
                        <div style="display: flex; align-items: center; gap: 8px;">
                            <strong style="font-size: 15px; color: #0F4C81;">${sched.title}</strong>
                            <span class="schedule-status-badge ${sched.status === 'published' ? 'status-published' : 'status-draft'}">${sched.status === 'published' ? 'Đã Xuất Bản' : 'Dự Thảo'}</span>
                        </div>
                        <div style="font-size: 12.5px; color: #64748B; margin-top: 4px;">
                            Thời gian: ${sched.startDate} đến ${sched.endDate} | Số cuộc họp: <strong>${(sched.items || []).length}</strong> | Cập nhật: ${sched.lastUpdated}
                        </div>
                    </div>
                    <div style="display: flex; gap: 8px;">
                        <button class="btn-action-icon" style="width: auto; padding: 6px 12px; font-weight: bold;" onclick="App.loadArchivedWeek(${sched.year}, ${sched.weekNumber})">📂 Mở Lịch Tuần</button>
                        <button class="btn-action-icon btn-export-word" style="width: auto; padding: 6px 12px;" onclick="ExportService.exportToWord(StorageService.getScheduleById('${sched.id}'))">📥 Tải Word</button>
                    </div>
                </div>
            `;
        });

        listEl.innerHTML = html;
    },

    loadArchivedWeek(year, weekNumber) {
        this.currentYear = year;
        this.currentWeek = weekNumber;
        document.getElementById("yearSelect").value = year;
        document.getElementById("weekSelect").value = weekNumber;
        this.loadCurrentSchedule();
        this.switchTab("schedule");
        this.renderAll();
        this.showToast(`Đã tải dữ liệu Lịch công tác Tuần ${weekNumber}/${year}`, "success");
    },

    // =========================================================================
    // VIEW CADRES & EMAILS (DANH BẠ CÁN BỘ)
    // =========================================================================
    renderCadresView() {
        const tbody = document.getElementById("cadresTableBody");
        const countBadge = document.getElementById("cadresCountBadge");
        const cadres = StorageService.getCadres();
        if (!tbody) return;

        const searchKw = (document.getElementById("cadreSearchInput")?.value || "").toLowerCase().trim();
        const deptFilter = document.getElementById("cadreDeptFilter")?.value || "all";

        let filtered = cadres.filter(cadre => {
            // Lọc theo phòng ban
            let matchDept = true;
            if (deptFilter !== "all") {
                const dept = (cadre.department || "") + " " + (cadre.position || "") + " " + (cadre.bloc || "");
                if (deptFilter === "Lãnh đạo") matchDept = dept.includes("Chủ tịch") || dept.includes("Lãnh đạo");
                else if (deptFilter === "Văn phòng") matchDept = dept.includes("Văn phòng HĐND");
                else if (deptFilter === "Kinh tế") matchDept = dept.includes("Kinh tế");
                else if (deptFilter === "Văn hóa") matchDept = dept.includes("Văn hóa");
                else if (deptFilter === "Hành chính công") matchDept = dept.includes("Hành chính công");
                else if (deptFilter === "Công an") matchDept = dept.includes("Công an") || dept.includes("Quân sự") || dept.includes("CHQS");
                else if (deptFilter === "Đảng") matchDept = dept.includes("Đảng") || dept.includes("MTTQ") || dept.includes("Hội") || dept.includes("Đoàn");
                else if (deptFilter === "Trường") matchDept = dept.includes("Trường") || dept.includes("MN") || dept.includes("TH") || dept.includes("THCS");
                else if (deptFilter === "Thôn") matchDept = dept.includes("Thôn") || dept.includes("Buôn") || dept.includes("TDP") || dept.includes("Tổ trưởng");
            }

            // Lọc theo từ khóa
            let matchSearch = true;
            if (searchKw) {
                const fullText = `${cadre.fullName} ${cadre.position} ${cadre.department} ${cadre.phone} ${cadre.email} ${cadre.note || ''}`.toLowerCase();
                matchSearch = fullText.includes(searchKw);
            }

            return matchDept && matchSearch;
        });

        if (countBadge) {
            countBadge.textContent = filtered.length;
        }

        if (filtered.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" style="text-align: center; padding: 30px; color: #64748B;">
                        Không tìm thấy cán bộ nào phù hợp với điều kiện tìm kiếm.
                    </td>
                </tr>
            `;
            return;
        }

        let html = "";
        filtered.forEach((cadre, idx) => {
            const phoneHTML = cadre.phone ? `
                <a href="tel:${cadre.phone.replace(/\s+/g, '')}" style="color: #0F4C81; font-weight: 700; text-decoration: none; display: inline-flex; align-items: center; gap: 4px;">
                    📞 ${escapeHTML(cadre.phone)}
                </a>
            ` : `<span style="color: #94A3B8;">—</span>`;

            const noteHTML = cadre.note ? `
                <div style="font-size: 11px; color: #64748B; margin-top: 2px; line-height: 1.35;">${escapeHTML(cadre.note)}</div>
            ` : '';

            html += `
                <tr>
                    <td style="text-align: center; font-weight: bold; color: #64748B;">${idx + 1}</td>
                    <td>
                        <strong style="font-size: 13.5px; color: #0F172A;">${escapeHTML(cadre.fullName)}</strong>
                    </td>
                    <td>
                        <div style="font-weight: 600; color: #1E293B;">${escapeHTML(cadre.position)}</div>
                        ${noteHTML}
                    </td>
                    <td>
                        <span style="font-size: 12.5px; color: #475569;">${escapeHTML(cadre.department || 'UBND Xã')}</span>
                    </td>
                    <td style="text-align: center;">
                        <span class="badge-bloc ${this.getBlocBadgeClass(cadre.bloc)}">${cadre.bloc || 'UBND'}</span>
                    </td>
                    <td>
                        ${phoneHTML}
                    </td>
                    <td style="color: #2563EB; font-size: 12.5px;">
                        <a href="mailto:${cadre.email}" style="color: #2563EB; text-decoration: none;">${escapeHTML(cadre.email)}</a>
                    </td>
                    <td style="text-align: center;">
                        ${AuthService.isAdmin() ? `<button class="btn-action-icon btn-delete" title="Xóa cán bộ" onclick="App.deleteCadre('${cadre.id}')">🗑️</button>` : '—'}
                    </td>
                </tr>
            `;
        });

        tbody.innerHTML = html;

        if (this._shouldScrollToToday && !this.searchQuery) {
            if (this.scrollToToday()) {
                this._shouldScrollToToday = false;
            }
        }
    },

    scrollToToday(smooth = true) {
        const todayEl = document.querySelector(".day-divider-row.is-today-divider");
        if (!todayEl) return false;
        requestAnimationFrame(() => {
            setTimeout(() => {
                todayEl.scrollIntoView({
                    behavior: smooth ? "smooth" : "auto",
                    block: "center",
                    inline: "nearest"
                });
            }, 120);
        });
        return true;
    },

    openAddCadreModal() {
        this.openModal("modalAddCadre");
    },

    saveNewCadre() {
        const fullName = document.getElementById("cadreFullName").value.trim();
        const position = document.getElementById("cadrePosition").value.trim();
        const bloc = document.getElementById("cadreBloc").value;
        const email = document.getElementById("cadreEmail").value.trim();
        const phone = document.getElementById("cadrePhone").value.trim();

        if (!fullName || !email) {
            alert("Vui lòng nhập họ tên và email công vụ!");
            return;
        }

        StorageService.saveCadre({ fullName, position, bloc, email, phone });
        this.renderCadresView();
        this.closeModal("modalAddCadre");
        this.showToast("Đã thêm cán bộ vào danh bạ nhận thông báo!", "success");
    },

    deleteCadre(id) {
        if (!confirm("Bạn có chắc chắn muốn xóa cán bộ này khỏi danh bạ nhận thông báo?")) return;
        StorageService.deleteCadre(id);
        this.renderCadresView();
        this.showToast("Đã xóa cán bộ khỏi danh bạ.", "success");
    },

    // =========================================================================
    // VIEW SETTINGS & BACKUP
    // =========================================================================
    renderSettingsView() {
        const org = StorageService.getOrganization();
        document.getElementById("setOrgName").value = org.fullName || "";
        document.getElementById("setOrgProvince").value = org.province || "";
        document.getElementById("setOrgEmail").value = org.email || "";
        document.getElementById("setOrgPhone").value = org.phone || "";
    },

    saveOrgSettings() {
        const org = StorageService.getOrganization();
        org.fullName = document.getElementById("setOrgName").value.trim();
        org.province = document.getElementById("setOrgProvince").value.trim();
        org.email = document.getElementById("setOrgEmail").value.trim();
        org.phone = document.getElementById("setOrgPhone").value.trim();

        StorageService.setOrganization(org);
        this.showToast("Đã lưu thông tin cấu hình hệ thống!", "success");
    },

    exportBackupJSON() {
        try {
            const json = StorageService.exportAllDataJSON();
            const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
            const now = new Date();
            const filename = `Backup_Lich_Cong_Tac_EaSup_${now.toISOString().slice(0, 10)}.json`;
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => {
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            }, 1000);
            this.showToast("Đã tải tệp sao lưu dữ liệu (.JSON) về máy thành công!", "success");
        } catch (e) {
            alert("Lỗi tải tệp sao lưu: " + e.message);
        }
    },

    importBackupJSON(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            const res = StorageService.importAllDataJSON(e.target.result);
            if (res.success) {
                alert("Đã khôi phục dữ liệu sao lưu thành công!");
                window.location.reload();
            } else {
                alert("Lỗi khi nhập dữ liệu: " + res.error);
            }
        };
        reader.readAsText(file);
    },

    resetAllData() {
        if (confirm("CẢNH BÁO: Hành động này sẽ đặt lại toàn bộ dữ liệu mẫu ban đầu của UBND Xã Ea Súp. Bạn có chắc chắn không?")) {
            StorageService.resetToDefault();
            window.location.reload();
        }
    },

    // =========================================================================
    // XÁC THỰC & ĐĂNG NHẬP (AUTH HANDLERS)
    // =========================================================================
    openLoginModal(noticeMessage = null) {
        this.openModal("modalLogin");
        const errAlert = document.getElementById("loginErrorAlert");
        if (errAlert) errAlert.style.display = "none";

        const inputUser = document.getElementById("loginUsername");
        if (inputUser) {
            setTimeout(() => inputUser.focus(), 150);
        }
        if (noticeMessage) {
            this.showToast(noticeMessage, "warning");
        }
    },

    togglePasswordVisibility(inputId, btn) {
        const input = document.getElementById(inputId);
        if (!input) return;
        if (input.type === "password") {
            input.type = "text";
            if (btn) btn.textContent = "🙈";
        } else {
            input.type = "password";
            if (btn) btn.textContent = "👁️";
        }
    },

    async handleAdminLogin(event) {
        if (event) event.preventDefault();
        await this.handleLoginSubmit();
    },

    async handleLoginSubmit() {
        const usernameInput = document.getElementById("loginUsername");
        const passwordInput = document.getElementById("loginPassword");
        const errAlert = document.getElementById("loginErrorAlert");
        const btnSubmit = document.getElementById("btnLoginSubmit");
        if (errAlert) errAlert.style.display = "none";

        if (!usernameInput || !passwordInput) return;

        const username = usernameInput.value.trim();
        const password = passwordInput.value;

        if (!username || !password) {
            if (errAlert) {
                errAlert.textContent = "⚠️ Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu!";
                errAlert.style.display = "block";
            }
            return;
        }

        if (btnSubmit) {
            btnSubmit.disabled = true;
            btnSubmit.innerHTML = `<span>⏳</span> Đang xác thực...`;
        }

        try {
            const res = await AuthService.login(username, password);
            if (res.success) {
                if (errAlert) errAlert.style.display = "none";
                this.closeModal("modalLogin");
                passwordInput.value = "";
                this.showToast(`Đăng nhập thành công! Chào mừng đồng chí ${res.user.fullName}.`, "success");

                // Cập nhật lại giao diện quyền và render bảng
                this.updateUIPermissions();
                this.renderAll();

                // Tự động kích hoạt tác vụ người dùng vừa bấm trước khi đăng nhập
                if (this.pendingAction) {
                    const act = this.pendingAction;
                    this.pendingAction = null;
                    setTimeout(() => {
                        if (act.type === 'edit') this.openEditItemModal(act.itemId, act.prefillDay);
                        else if (act.type === 'duplicate') this.duplicateItem(act.itemId);
                        else if (act.type === 'delete') this.deleteItem(act.itemId);
                        else if (act.type === 'create') this.openEditItemModal();
                        else if (act.type === 'newWeek') this.openCreateWeekModal();
                        else if (act.type === 'email') this.openEmailModal();
                        else if (act.type === 'publish') this.handleSaveAndPublish();
                    }, 350);
                }
            } else {
                if (errAlert) {
                    errAlert.innerHTML = `⚠️ ${res.message}`;
                    errAlert.style.display = "block";
                }
                this.showToast(res.message, "error");
            }
        } catch (e) {
            if (errAlert) {
                errAlert.innerHTML = `⚠️ Lỗi đăng nhập: ${e.message || e}`;
                errAlert.style.display = "block";
            }
        } finally {
            if (btnSubmit) {
                btnSubmit.disabled = false;
                btnSubmit.innerHTML = `🔐 Đăng Nhập Quản Trị`;
            }
        }
    },

    async exportScheduleWord() {
        if (!this.currentSchedule) {
            this.showToast("Chưa có dữ liệu lịch tuần để xuất Word!", "warning");
            return;
        }
        const weekId = this.currentSchedule.id || `sched_${this.currentSchedule.year}_w${this.currentSchedule.weekNumber}`;
        this.showToast(`Đang kết xuất văn bản Word chuẩn Nghị định 30/2020/NĐ-CP...`, "info");
        try {
            // Thử gọi endpoint backend python-docx
            window.location.href = `/api/schedule/export-word/${encodeURIComponent(weekId)}`;
        } catch (e) {
            ExportService.exportToWord(this.currentSchedule);
        }
    },

    quickLogin(userKey) {
        const user = AuthService.loginAsDemoUser(userKey);
        if (user) {
            this.closeModal("modalLogin");
            this.showToast(`Đăng nhập thành công với tài khoản: ${user.fullName} (${user.roleName})`, "success");
        }
    },

    handleLogout() {
        const roleDropdown = document.getElementById("roleDropdownMenu");
        if (roleDropdown) roleDropdown.classList.remove("show");
        AuthService.logout();
        this.showToast("Đã đăng xuất tài khoản. Hiện bạn đang ở Chế độ Khách (Chỉ xem).", "info");
    },

    // =========================================================================
    // TRUNG TÂM SAO LƯU & KHÔI PHỤC DỮ LIỆU (BACKUP & RESTORE CONTROLLER)
    // =========================================================================
    async openBackupModal() {
        this.openModal("modalBackupRestore");
        await this.renderBackupList();
    },

    async renderBackupList() {
        const container = document.getElementById("backupListContainer");
        if (!container) return;
        container.innerHTML = `<div style="text-align: center; color: #64748B; padding: 15px; font-size: 13px;">⏳ Đang tải danh sách điểm sao lưu...</div>`;

        const backups = await StorageService.getBackupsList();
        if (!backups || backups.length === 0) {
            container.innerHTML = `<div style="text-align: center; color: #64748B; padding: 15px; font-size: 13px;">Chưa có bản sao lưu nào được ghi nhận.</div>`;
            return;
        }

        let html = '<div style="display: flex; flex-direction: column; gap: 8px;">';
        backups.forEach(b => {
            html += `
                <div style="display: flex; justify-content: space-between; align-items: center; background: #fff; border: 1px solid #E2E8F0; padding: 8px 12px; border-radius: 6px;">
                    <div>
                        <div style="font-weight: 700; font-size: 13px; color: #0F172A;">🕒 ${escapeHTML(b.time)}</div>
                        <div style="font-size: 11.5px; color: #64748B;">Tệp: <code>${escapeHTML(b.filename)}</code> • ${b.size} • <b>${b.itemCount} mục công tác</b> (${b.weekCount} tuần)</div>
                    </div>
                    <button type="button" class="btn-sm" onclick="App.handleRestoreBackup('${escapeHTML(b.filename)}')" style="background: #10B981; color: #fff; border: none; padding: 5px 10px; border-radius: 4px; font-weight: 700; cursor: pointer; font-size: 12px;">
                        🔄 Khôi Phục
                    </button>
                </div>
            `;
        });
        html += '</div>';
        container.innerHTML = html;
    },

    async handleRestoreAllData() {
        if (!confirm("Bạn có chắc chắn muốn khôi phục toàn bộ dữ liệu lịch công tác từ máy chủ VPS?")) {
            return;
        }

        const btn = document.activeElement;
        if (btn && btn.tagName === "BUTTON") btn.disabled = true;

        this.showBackupAlert("⏳ Đang khôi phục toàn bộ dữ liệu từ máy chủ VPS...", "info");

        const res = await StorageService.restoreAllDataFromServer();
        if (btn && btn.tagName === "BUTTON") btn.disabled = false;

        if (res.success) {
            this.loadCurrentSchedule();
            this.populateWeekOptions();
            this.renderAll();
            this.showBackupAlert("✅ " + res.message, "success");
            this.showToast("Khôi phục toàn bộ dữ liệu thành công!", "success");
            await this.renderBackupList();
        } else {
            this.showBackupAlert("❌ " + res.message, "error");
            this.showToast(res.message, "error");
        }
    },

    async handleRestoreBackup(filename) {
        if (!confirm(`Bạn có chắc chắn muốn khôi phục dữ liệu từ bản sao lưu:\n${filename}?\nDữ liệu hiện tại sẽ được thay thế bằng bản sao lưu này.`)) {
            return;
        }

        const res = await StorageService.restoreFromBackupFile(filename);
        if (res.success) {
            this.loadCurrentSchedule();
            this.populateWeekOptions();
            this.renderAll();
            this.showBackupAlert("✅ " + res.message, "success");
            this.showToast("Khôi phục dữ liệu thành công!", "success");
            await this.renderBackupList();
        } else {
            this.showBackupAlert("❌ " + res.message, "error");
        }
    },

    async handleCreateManualBackup() {
        const res = await StorageService.createManualBackup("manual");
        if (res.success) {
            this.showBackupAlert(`✅ Đã tạo điểm sao lưu mới: ${res.filename}`, "success");
            this.showToast("Đã tạo điểm sao lưu an toàn!", "success");
            await this.renderBackupList();
        } else {
            this.showBackupAlert("❌ Lỗi tạo bản sao lưu", "error");
        }
    },

    handleImportBackupFile(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const parsed = JSON.parse(e.target.result);
                if (!Array.isArray(parsed)) {
                    alert("Tệp JSON không đúng định dạng danh sách lịch tuần.");
                    return;
                }
                const res = await StorageService.importBackupSchedules(parsed);
                if (res.success) {
                    this.loadCurrentSchedule();
                    this.populateWeekOptions();
                    this.renderAll();
                    this.showBackupAlert("✅ Đã nhập và khôi phục dữ liệu từ tệp thành công!", "success");
                    this.showToast("Đã nhập dữ liệu thành công!", "success");
                    await this.renderBackupList();
                } else {
                    this.showBackupAlert("❌ " + res.message, "error");
                }
            } catch (err) {
                alert("Lỗi đọc tệp JSON: " + err.message);
            }
        };
        reader.readAsText(file);
    },

    showBackupAlert(msg, type = "success") {
        const alertEl = document.getElementById("backupAlertMsg");
        if (!alertEl) return;
        alertEl.style.display = "block";
        alertEl.style.background = type === "success" ? "#ECFDF5" : "#FEF2F2";
        alertEl.style.border = type === "success" ? "1px solid #A7F3D0" : "1px solid #FECACA";
        alertEl.style.color = type === "success" ? "#065F46" : "#DC2626";
        alertEl.innerHTML = msg;
        setTimeout(() => {
            if (alertEl) alertEl.style.display = "none";
        }, 6000);
    },

    // =========================================================================
    // CÀI ĐẶT HỆ THỐNG & AI GEMINI
    // =========================================================================
    renderSettingsView() {
        const org = StorageService.getOrgSettings ? StorageService.getOrgSettings() : null;
        if (org) {
            const orgNameEl = document.getElementById("setOrgName");
            const orgProvEl = document.getElementById("setOrgProvince");
            const orgEmailEl = document.getElementById("setOrgEmail");
            const orgPhoneEl = document.getElementById("setOrgPhone");
            if (orgNameEl && org.name) orgNameEl.value = org.name;
            if (orgProvEl && org.province) orgProvEl.value = org.province;
            if (orgEmailEl && org.email) orgEmailEl.value = org.email;
            if (orgPhoneEl && org.phone) orgPhoneEl.value = org.phone;
        }

        // Gemini settings
        const keyInput = document.getElementById("settingGeminiApiKey");
        const modelSelect = document.getElementById("settingGeminiModel");
        if (typeof GeminiExtractorService !== "undefined") {
            if (keyInput) keyInput.value = GeminiExtractorService.getApiKey() || "";
            if (modelSelect) modelSelect.value = GeminiExtractorService.getModel() || "gemini-3.5-flash";
        }
    },

    saveOrgSettings() {
        const orgData = StorageService.getOrgSettings ? StorageService.getOrgSettings() : {};
        orgData.name = document.getElementById("setOrgName")?.value.trim() || "";
        orgData.province = document.getElementById("setOrgProvince")?.value.trim() || "";
        orgData.email = document.getElementById("setOrgEmail")?.value.trim() || "";
        orgData.phone = document.getElementById("setOrgPhone")?.value.trim() || "";
        if (StorageService.saveOrgSettings) {
            StorageService.saveOrgSettings(orgData);
        } else {
            localStorage.setItem("easup_org_settings", JSON.stringify(orgData));
        }
        this.showToast("Đã lưu cấu hình thông tin đơn vị thành công!", "success");
    },

    saveGeminiSettings() {
        let key = document.getElementById("settingGeminiApiKey")?.value.trim() || "";
        key = key.replace(/^["']|["']$/g, "").trim();
        const model = document.getElementById("settingGeminiModel")?.value || "gemini-3.5-flash";
        if (typeof GeminiExtractorService !== "undefined") {
            GeminiExtractorService.saveApiKey(key);
            GeminiExtractorService.saveModel(model);
        }

        // Lưu đa tầng vào Org Settings và đồng bộ máy chủ VPS
        const orgData = StorageService.getOrgSettings ? StorageService.getOrgSettings() : {};
        orgData.geminiApiKey = key;
        orgData.geminiModel = model;
        if (StorageService.saveOrgSettings) {
            StorageService.saveOrgSettings(orgData);
        } else {
            localStorage.setItem("easup_org_settings", JSON.stringify(orgData));
        }

        const statusEl = document.getElementById("geminiKeyStatus");
        if (statusEl) {
            if (key) {
                const isAQ = key.startsWith("AQ.");
                statusEl.textContent = `✅ Đã lưu cố định API Key (${isAQ ? 'Chuẩn mới AQ.Ab8...' : 'Chuẩn AIzaSy...'}) vĩnh viễn!`;
                statusEl.style.color = "#16A34A";
            } else {
                statusEl.textContent = "⚠️ Đã xóa API Key!";
                statusEl.style.color = "#CA8A04";
            }
        }
        this.showToast("Đã lưu cấu hình AI Gemini vĩnh viễn thành công!", "success");
    },

    async testGeminiConnection() {
        let key = document.getElementById("settingGeminiApiKey")?.value.trim() || (typeof GeminiExtractorService !== "undefined" ? GeminiExtractorService.getApiKey() : "");
        key = key.replace(/^["']|["']$/g, "").trim();
        const model = document.getElementById("settingGeminiModel")?.value || (typeof GeminiExtractorService !== "undefined" ? GeminiExtractorService.getModel() : "gemini-3.5-flash");
        const statusEl = document.getElementById("geminiKeyStatus");

        if (!key) {
            if (statusEl) {
                statusEl.textContent = "❌ Vui lòng nhập API Key (AQ.Ab8... hoặc AIzaSy...) để kiểm tra!";
                statusEl.style.color = "#DC2626";
            }
            this.showToast("Vui lòng nhập API Key!", "warning");
            return;
        }

        if (statusEl) {
            statusEl.textContent = "⏳ Đang kiểm tra kết nối với Google AI...";
            statusEl.style.color = "#4F46E5";
        }

        try {
            const res = await GeminiExtractorService.testConnection(key, model);
            if (res.success) {
                if (statusEl) {
                    statusEl.textContent = "✅ " + res.message;
                    statusEl.style.color = "#16A34A";
                }
                this.showToast("Kết nối Google Gemini thành công!", "success");
            } else {
                if (statusEl) {
                    statusEl.textContent = "❌ " + res.message;
                    statusEl.style.color = "#DC2626";
                }
                this.showToast(res.message, "error");
            }
        } catch (err) {
            if (statusEl) {
                statusEl.textContent = "❌ Lỗi: " + err.message;
                statusEl.style.color = "#DC2626";
            }
            this.showToast("Lỗi kết nối Gemini: " + err.message, "error");
        }
    },

    togglePasswordVisibility(inputId, btn) {
        const input = document.getElementById(inputId);
        if (!input) return;
        if (input.type === "password") {
            input.type = "text";
            if (btn) btn.textContent = "🙈";
        } else {
            input.type = "password";
            if (btn) btn.textContent = "👁️";
        }
    },

    // =========================================================================
    // MODAL BÓC TÁCH LỊCH CÔNG TÁC BẰNG GEMINI AI
    // =========================================================================
    openAIExtractModal() {
        try {
            console.log("App.openAIExtractModal called");
            if (!AuthService.isAdmin() && !AuthService.canEdit()) {
                this.openLoginModal("Vui lòng đăng nhập với quyền Super Admin để sử dụng tính năng Bóc tách lịch AI!");
                return;
            }

            // Populate target week options
            const selectEl = document.getElementById("aiTargetWeekSelect");
            if (selectEl && typeof StorageService !== "undefined" && StorageService.populateWeekSelect) {
                StorageService.populateWeekSelect(selectEl, this.currentWeek, this.currentYear);
            }

            // Kiểm tra trạng thái API Key đã lưu trong trình duyệt
            const currentApiKey = (typeof GeminiExtractorService !== "undefined") ? GeminiExtractorService.getApiKey() : "";
            const statusBadge = document.getElementById("aiModalApiKeyStatusBadge");
            const statusText = document.getElementById("aiModalApiKeyStatusText");
            if (statusBadge && statusText) {
                if (currentApiKey) {
                    const isAQ = currentApiKey.startsWith("AQ.");
                    statusBadge.style.background = "#ECFDF5";
                    statusBadge.style.color = "#065F46";
                    statusBadge.style.borderColor = "#A7F3D0";
                    statusText.textContent = `Đã kích hoạt API Key (${isAQ ? 'Chuẩn mới AQ.Ab8...' : 'Chuẩn AIzaSy...'})`;
                } else {
                    statusBadge.style.background = "#FEF2F2";
                    statusBadge.style.color = "#991B1B";
                    statusBadge.style.borderColor = "#FECACA";
                    statusText.textContent = `Chưa có API Key! Bấm Cài đặt để thêm`;
                }
            }

            // Populate AI Model select if stored
            const modalModelSelect = document.getElementById("aiModalModelSelect");
            if (modalModelSelect && typeof GeminiExtractorService !== "undefined") {
                modalModelSelect.value = GeminiExtractorService.getModel() || "gemini-3.5-flash";
            }

            // Reset step view
            this.backToAiInputStep();
            this.clearAiSelectedFile();
            const rawTextEl = document.getElementById("aiRawTextInput");
            if (rawTextEl) rawTextEl.value = "";

            const appendRadio = document.querySelector('input[name="aiImportMode"][value="append"]');
            if (appendRadio) appendRadio.checked = true;

            // Setup dropzone listeners
            this.setupAiDropzone();

            this.openModal("modalAIExtractor");
        } catch (err) {
            console.error("Lỗi khi mở giao diện Bóc tách AI:", err);
            alert("Lỗi khi mở giao diện Bóc tách AI: " + err.message);
        }
    },

    openSettingsViewFromModal() {
        this.closeModal("modalAIExtractor");
        this.switchView("settings");
        setTimeout(() => {
            const keyInput = document.getElementById("settingGeminiApiKey");
            if (keyInput) {
                keyInput.focus();
                keyInput.scrollIntoView({ behavior: "smooth", block: "center" });
            }
        }, 200);
    },

    setupAiDropzone() {
        const dropzone = document.getElementById("aiDropzone");
        if (!dropzone || dropzone.dataset.initialized) return;
        dropzone.dataset.initialized = "true";

        // Bấm vào bất kỳ đâu trong khung dropzone để mở hộp thoại chọn tệp
        dropzone.addEventListener("click", (e) => {
            this.triggerAiFilePicker(e);
        });

        // Xử lý kéo thả tệp (Drag & Drop)
        ["dragenter", "dragover"].forEach(eventName => {
            dropzone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
                dropzone.classList.add("dragover");
            }, false);
        });

        ["dragleave", "drop"].forEach(eventName => {
            dropzone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
                dropzone.classList.remove("dragover");
            }, false);
        });

        dropzone.addEventListener("drop", (e) => {
            const dt = e.dataTransfer;
            const files = dt.files;
            if (files && files.length > 0) {
                this.setAiSelectedFile(files[0]);
            }
        });
    },

    triggerAiFilePicker(e) {
        if (e && e.target && e.target.id === "aiFileInput") return;
        const fileInput = document.getElementById("aiFileInput");
        if (fileInput) {
            fileInput.value = "";
            fileInput.click();
        }
    },

    switchAiInputMode(mode) {
        this.aiInputMode = mode;
        const btnFile = document.getElementById("btnAiTabFile");
        const btnText = document.getElementById("btnAiTabRaw") || document.getElementById("btnAiTabText");
        const panelFile = document.getElementById("aiFileSection") || document.getElementById("aiPanelFile");
        const panelText = document.getElementById("aiRawSection") || document.getElementById("aiPanelText");

        if (mode === "file") {
            btnFile?.classList.add("active");
            if (btnFile) {
                btnFile.style.background = "#EEF2FF";
                btnFile.style.color = "#3730A3";
                btnFile.style.borderColor = "#818CF8";
            }
            btnText?.classList.remove("active");
            if (btnText) {
                btnText.style.background = "#FFFFFF";
                btnText.style.color = "#64748B";
                btnText.style.borderColor = "#CBD5E1";
            }
            if (panelFile) panelFile.style.display = "block";
            if (panelText) panelText.style.display = "none";
        } else {
            btnText?.classList.add("active");
            if (btnText) {
                btnText.style.background = "#EEF2FF";
                btnText.style.color = "#3730A3";
                btnText.style.borderColor = "#818CF8";
            }
            btnFile?.classList.remove("active");
            if (btnFile) {
                btnFile.style.background = "#FFFFFF";
                btnFile.style.color = "#64748B";
                btnFile.style.borderColor = "#CBD5E1";
            }
            if (panelText) panelText.style.display = "block";
            if (panelFile) panelFile.style.display = "none";
        }
    },

    handleAiFileSelected(event) {
        let file = null;
        if (event instanceof File) {
            file = event;
        } else if (event && event.target && event.target.files && event.target.files.length > 0) {
            file = event.target.files[0];
        } else if (event && event.length > 0) {
            file = event[0];
        } else {
            const input = document.getElementById("aiFileInput");
            if (input && input.files && input.files.length > 0) {
                file = input.files[0];
            }
        }
        if (file) {
            this.setAiSelectedFile(file);
        }
    },

    setAiSelectedFile(file) {
        if (!file) return;
        if (file.size > 25 * 1024 * 1024) {
            alert("Kích thước tệp quá lớn (>25MB). Vui lòng chọn tệp nhỏ hơn!");
            return;
        }
        this.aiSelectedFile = file;
        const infoEl = document.getElementById("aiSelectedFileInfo");
        const nameEl = document.getElementById("aiSelectedFileName") || document.getElementById("aiFileName");
        const sizeEl = document.getElementById("aiSelectedFileSize") || document.getElementById("aiFileSize");
        const iconEl = document.getElementById("aiSelectedFileIcon") || document.getElementById("aiFileIcon");

        if (infoEl) infoEl.style.display = "flex";
        if (nameEl) nameEl.textContent = file.name;
        const sizeStr = file.size > 1048576 
            ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` 
            : `${(file.size / 1024).toFixed(1)} KB`;
        if (sizeEl) sizeEl.textContent = sizeStr;

        const ext = file.name.split(".").pop().toLowerCase();
        let icon = "📄";
        if (ext === "pdf") icon = "📕";
        else if (["doc", "docx"].includes(ext)) icon = "📘";
        else if (["png", "jpg", "jpeg", "webp", "bmp"].includes(ext)) icon = "🖼️";
        else if (ext === "txt") icon = "📝";
        if (iconEl) iconEl.textContent = icon;
    },

    clearAiSelectedFile() {
        this.aiSelectedFile = null;
        const fileInput = document.getElementById("aiFileInput");
        if (fileInput) fileInput.value = "";
        const infoEl = document.getElementById("aiSelectedFileInfo");
        if (infoEl) infoEl.style.display = "none";
    },

    cancelAiExtraction() {
        if (typeof GeminiExtractorService !== "undefined") {
            GeminiExtractorService.cancelExtraction();
        }
        this.backToAiInputStep();
        this.showToast("Đã dừng quá trình bóc tách. Bạn có thể đổi mô hình hoặc chọn cách khác.", "info");
    },

    closeAiModal() {
        if (typeof window.closeAiExtractorModal === "function") {
            window.closeAiExtractorModal();
            return;
        }
        if (typeof GeminiExtractorService !== "undefined") {
            GeminiExtractorService.cancelExtraction();
        }
        this.closeModal("modalAIExtractor");
    },

    backToAiInputStep() {
        const modalEl = document.getElementById("modalAIExtractor");
        const modalContainer = modalEl ? modalEl.querySelector(".ai-modal-container") : null;
        if (modalContainer) modalContainer.classList.remove("ai-modal-review");

        const stepInput = document.getElementById("aiStepInput");
        const stepLoading = document.getElementById("aiStepLoading");
        const stepReview = document.getElementById("aiStepReview");
        if (stepInput) stepInput.style.display = "block";
        if (stepLoading) stepLoading.style.display = "none";
        if (stepReview) stepReview.style.display = "none";

        const appendRadio = document.querySelector('input[name="aiImportMode"][value="append"]');
        if (appendRadio) appendRadio.checked = true;
    },

    async executeAiExtraction() {
        // Kiểm tra API Key từ Cài Đặt Hệ Thống
        let apiKey = (typeof GeminiExtractorService !== "undefined") ? GeminiExtractorService.getApiKey() : "";
        if (!apiKey) {
            alert("Hệ thống chưa tìm thấy Google Gemini API Key trong Cài Đặt Hệ Thống!\n\nVui lòng vào mục '⚙️ Cài đặt hệ thống' -> 'Cấu hình Trí tuệ nhân tạo (Gemini AI)' để lưu API Key một lần duy nhất, hệ thống sẽ ghi nhớ vĩnh viễn trên trình duyệt này.");
            this.openSettingsViewFromModal();
            return;
        }

        // Selected AI Model (Mặc định gemini-3.5-flash)
        const selectedModel = document.getElementById("aiModalModelSelect")?.value || (typeof GeminiExtractorService !== "undefined" ? GeminiExtractorService.getModel() : "gemini-3.5-flash");
        if (typeof GeminiExtractorService !== "undefined") {
            GeminiExtractorService.saveModel(selectedModel);
        }

        // Target Week & Year
        const targetWeek = parseInt(document.getElementById("aiTargetWeekSelect")?.value || this.currentWeek, 10);
        const targetYear = this.currentYear;

        let fileToProcess = null;
        let textToProcess = "";

        if (this.aiInputMode === "file") {
            if (!this.aiSelectedFile) {
                alert("Vui lòng chọn hoặc kéo thả tệp lịch công tác (PDF, Word, Ảnh scan) cần bóc tách!");
                return;
            }
            fileToProcess = this.aiSelectedFile;
        } else {
            textToProcess = document.getElementById("aiRawTextInput")?.value.trim() || "";
            if (!textToProcess) {
                alert("Vui lòng dán nội dung văn bản lịch công tác cần bóc tách!");
                document.getElementById("aiRawTextInput")?.focus();
                return;
            }
        }

        // Transition to Step 2: Radar Loading
        const stepInput = document.getElementById("aiStepInput");
        const stepLoading = document.getElementById("aiStepLoading");
        const stepReview = document.getElementById("aiStepReview");

        if (stepInput) stepInput.style.display = "none";
        if (stepLoading) stepLoading.style.display = "block";
        if (stepReview) stepReview.style.display = "none";

        const progressEl = document.getElementById("aiLoadingProgress");
        const titleEl = document.getElementById("aiLoadingTitle");
        const subEl = document.getElementById("aiLoadingSub");

        const updateProgress = (msg, pct) => {
            if (progressEl) progressEl.style.width = pct + "%";
            if (titleEl) titleEl.textContent = "Đang xử lý tài liệu (" + pct + "%)...";
            if (subEl) subEl.textContent = msg;
        };

        try {
            updateProgress("Đang kết nối Gemini AI (" + selectedModel + ")...", 20);

            const result = await GeminiExtractorService.extractSchedule({
                file: fileToProcess,
                rawText: textToProcess,
                targetWeek: targetWeek,
                targetYear: targetYear,
                apiKey: apiKey,
                model: selectedModel,
                onProgress: (msg, pct) => updateProgress(msg, pct)
            });

            if (!result || !result.items || result.items.length === 0) {
                throw new Error("Không tìm thấy mục công tác nào trong tài liệu hoặc không thể nhận diện thể thức!");
            }

            this.aiExtractedItems = result.items;
            this.aiTargetWeek = targetWeek;
            this.aiTargetYear = targetYear;

            // Transition to Step 3: Review Table
            const modalEl = document.getElementById("modalAIExtractor");
            const modalContainer = modalEl ? modalEl.querySelector(".ai-modal-container") : null;
            if (modalContainer) modalContainer.classList.add("ai-modal-review");

            if (stepInput) stepInput.style.display = "none";
            if (stepLoading) stepLoading.style.display = "none";
            if (stepReview) stepReview.style.display = "block";

            // Đặt mặc định chọn giữ lịch cũ & thêm các mục mới
            const appendRadio = document.querySelector('input[name="aiImportMode"][value="append"]');
            if (appendRadio) appendRadio.checked = true;

            const summaryEl = document.getElementById("aiReviewSummary");
            if (summaryEl) summaryEl.textContent = `Đã trích xuất được ${this.aiExtractedItems.length} mục công tác (Tuần ${targetWeek}/${targetYear})`;

            const weekLabelEl = document.getElementById("aiTargetWeekLabel");
            if (weekLabelEl) weekLabelEl.textContent = `Tuần ${targetWeek}/${targetYear}`;

            this.renderAIExtractedItemsTable();
            const modelNotice = result.usedLocalFallback
                ? " (chế độ dự phòng cục bộ)"
                : (result.modelUsed && result.modelUsed !== selectedModel ? ` (qua ${result.modelUsed})` : "");
            this.showToast(`Bóc tách thành công ${this.aiExtractedItems.length} mục công tác${modelNotice}!`, "success");

        } catch (err) {
            console.error("AI Extraction Error:", err);
            this.backToAiInputStep();

            // Nếu người dùng chủ động bấm Dừng / Hủy / Đóng modal, không hiển thị alert lỗi
            if (err.isAborted || err.name === "AbortError" || err.message?.includes("dừng theo yêu cầu") || err.message?.includes("Hủy bởi người dùng")) {
                return;
            }

            if (err.isFatalAuth) {
                if (confirm("Thông báo xác thực API Key:\n\n" + err.message + "\n\nBạn có muốn mở ngay phần Cài đặt hệ thống để cập nhật API Key mới không?")) {
                    this.openSettingsViewFromModal();
                }
                return;
            }

            // Không tự tiện mở khung yêu cầu đổi API key khi lỗi bận máy chủ hoặc đường truyền
            alert("Thông báo bóc tách AI:\n\n" + err.message);
        }
    },

    renderAIExtractedItemsTable() {
        const tbody = document.getElementById("aiReviewTableBody");
        if (!tbody) return;
        tbody.innerHTML = "";

        const days = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"];
        const blocs = ["UBND", "Đảng ủy", "HĐND", "MTTQ", "Khác"];

        this.aiExtractedItems.forEach((item, idx) => {
            const tr = document.createElement("tr");
            tr.dataset.index = idx;
            tr.style.borderBottom = "1px solid #E2E8F0";

            let dayOpts = "";
            days.forEach(d => {
                dayOpts += `<option value="${d}" ${item.dayOfWeek === d ? "selected" : ""}>${d}</option>`;
            });

            let blocOpts = "";
            blocs.forEach(b => {
                blocOpts += `<option value="${b}" ${item.bloc === b ? "selected" : ""}>${b}</option>`;
            });

            tr.innerHTML = `
                <td style="text-align: center; vertical-align: middle; padding: 6px 4px;">
                    <input type="checkbox" class="ai-item-check" data-index="${idx}" ${item._checked !== false ? "checked" : ""}>
                </td>
                <td style="padding: 4px;">
                    <select class="ai-cell-input ai-field-day" style="width: 100%; padding: 4px; font-weight: 700; border: 1px solid #CBD5E1; border-radius: 4px;">
                        ${dayOpts}
                    </select>
                    <input type="text" class="ai-cell-input ai-field-date" value="${escapeHTML(item.date || '')}" placeholder="DD/MM/YYYY" style="width: 100%; margin-top: 3px; font-size: 11px; padding: 2px 4px; border: 1px solid #E2E8F0; border-radius: 4px;">
                </td>
                <td style="padding: 4px;">
                    <input type="text" class="ai-cell-input ai-field-time" value="${escapeHTML(item.time || '08h00')}" placeholder="08h00" style="width: 100%; font-weight: 600; padding: 4px; border: 1px solid #CBD5E1; border-radius: 4px;">
                </td>
                <td style="padding: 4px;">
                    <select class="ai-cell-input ai-field-bloc" style="width: 100%; font-weight: 700; padding: 4px; border: 1px solid #CBD5E1; border-radius: 4px;">
                        ${blocOpts}
                    </select>
                </td>
                <td class="col-ai-content" style="padding: 6px;">
                    <textarea class="ai-cell-input ai-field-content" rows="3" style="width: 100%; min-height: 68px; font-size: 13px; line-height: 1.45; padding: 6px 8px; border: 1.5px solid #94A3B8; border-radius: 6px; resize: vertical; box-sizing: border-box; font-family: inherit; font-weight: 500; color: #0F172A;">${escapeHTML(item.content || '')}</textarea>
                </td>
                <td style="padding: 4px;">
                    <input type="text" class="ai-cell-input ai-field-leader" value="${escapeHTML(item.leader || '')}" placeholder="Chủ trì / Lãnh đạo" style="width: 100%; font-weight: 600; font-size: 12px; padding: 4px; border: 1px solid #CBD5E1; border-radius: 4px;">
                </td>
                <td style="padding: 4px;">
                    <input type="text" class="ai-cell-input ai-field-location" value="${escapeHTML(item.location || '')}" placeholder="Địa điểm..." style="width: 100%; font-size: 12px; padding: 4px; border: 1px solid #CBD5E1; border-radius: 4px;">
                </td>
                <td style="padding: 4px;">
                    <input type="text" class="ai-cell-input ai-field-participants" value="${escapeHTML(item.participants || '')}" placeholder="Thành phần..." style="width: 100%; font-size: 11.5px; padding: 4px; border: 1px solid #CBD5E1; border-radius: 4px;">
                </td>
                <td style="padding: 4px;">
                    <input type="text" class="ai-cell-input ai-field-vehicle" value="${escapeHTML(item.vehicle || 'Tự túc phương tiện')}" placeholder="Tự túc / Lái xe..." style="width: 100%; font-size: 11.5px; padding: 4px; border: 1px solid #CBD5E1; border-radius: 4px;">
                </td>
                <td style="text-align: center; vertical-align: middle; padding: 4px;">
                    <button type="button" onclick="App.deleteAiExtractedRow(${idx})" style="background: none; border: none; color: #DC2626; cursor: pointer; font-size: 15px; font-weight: bold;" title="Xóa hàng">✕</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    },

    toggleAiSelectAll(checked) {
        document.querySelectorAll(".ai-item-check").forEach(cb => {
            cb.checked = checked;
        });
    },

    addAiReviewRow() {
        this.syncCurrentReviewEdits();
        this.aiExtractedItems.push({
            id: "item_ai_" + Date.now() + "_" + Math.random().toString(36).substr(2, 4),
            dayOfWeek: "Thứ Hai",
            date: "",
            time: "08h00",
            bloc: "UBND",
            content: "Nội dung công tác mới...",
            leader: "Lãnh đạo UBND xã",
            location: "Hội trường UBND xã",
            participants: "",
            vehicle: "Tự túc phương tiện",
            _checked: true
        });
        this.renderAIExtractedItemsTable();
    },

    deleteAiExtractedRow(index) {
        this.syncCurrentReviewEdits();
        this.aiExtractedItems.splice(index, 1);
        this.renderAIExtractedItemsTable();
        const summaryEl = document.getElementById("aiReviewSummary");
        if (summaryEl) summaryEl.textContent = `Đã trích xuất được ${this.aiExtractedItems.length} mục công tác`;
    },

    syncCurrentReviewEdits() {
        const rows = document.querySelectorAll("#aiReviewTableBody tr");
        const updated = [];
        rows.forEach((r) => {
            const idx = parseInt(r.dataset.index, 10);
            const orig = this.aiExtractedItems[idx] || {};
            const isChecked = r.querySelector(".ai-item-check")?.checked ?? true;
            const day = r.querySelector(".ai-field-day")?.value || "Thứ Hai";
            const date = r.querySelector(".ai-field-date")?.value.trim() || "";
            const time = r.querySelector(".ai-field-time")?.value.trim() || "08h00";
            const bloc = r.querySelector(".ai-field-bloc")?.value || "UBND";
            const content = r.querySelector(".ai-field-content")?.value.trim() || "";
            const leader = r.querySelector(".ai-field-leader")?.value.trim() || "";
            const location = r.querySelector(".ai-field-location")?.value.trim() || "";
            const participants = r.querySelector(".ai-field-participants")?.value.trim() || "";
            const vehicle = r.querySelector(".ai-field-vehicle")?.value.trim() || orig.vehicle || "Tự túc phương tiện";

            updated.push({
                ...orig,
                id: orig.id || "item_ai_" + Date.now() + "_" + Math.random().toString(36).substr(2, 4),
                dayOfWeek: day,
                date: date,
                time: time,
                bloc: bloc,
                content: content,
                leader: leader,
                location: location,
                participants: participants,
                vehicle: vehicle,
                _checked: isChecked
            });
        });
        this.aiExtractedItems = updated;
    },

    async applyAIExtractedItemsToSchedule() {
        this.syncCurrentReviewEdits();
        const selectedItems = this.aiExtractedItems.filter(item => item._checked !== false);

        if (selectedItems.length === 0) {
            alert("Vui lòng tích chọn ít nhất 1 mục công tác để nạp vào lịch!");
            return;
        }

        const importMode = document.querySelector('input[name="aiImportMode"]:checked')?.value || "append";
        const targetWeek = this.aiTargetWeek || this.currentWeek;
        const targetYear = this.aiTargetYear || this.currentYear;

        let schedule = StorageService.getScheduleByWeek(targetYear, targetWeek);
        const user = AuthService.getCurrentUser();
        const nowStr = new Date().toLocaleString("vi-VN");

        if (!schedule) {
            const dateRange = StorageService.getWeekDateRange(targetWeek, targetYear);
            schedule = {
                year: targetYear,
                weekNumber: targetWeek,
                title: `LỊCH CÔNG TÁC TUẦN ${targetWeek} NĂM ${targetYear}`,
                startDate: dateRange.startISO || `${targetYear}-01-01`,
                endDate: dateRange.endISO || `${targetYear}-01-07`,
                status: "published",
                updatedBy: user ? user.fullName : "Super Admin",
                lastUpdated: nowStr,
                items: []
            };
        } else {
            schedule.updatedBy = user ? user.fullName : "Super Admin";
            schedule.lastUpdated = nowStr;
        }

        const cleanItems = selectedItems.map(item => {
            const { _checked, ...rest } = item;
            return {
                ...rest,
                id: rest.id || "item_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6)
            };
        });

        if (importMode === "replace") {
            schedule.items = cleanItems;
        } else {
            schedule.items = [...(schedule.items || []), ...cleanItems];
        }

        // Sắp xếp thứ tự ngày & giờ
        const dayOrder = { "Thứ Hai": 1, "Thứ Ba": 2, "Thứ Tư": 3, "Thứ Năm": 4, "Thứ Sáu": 5, "Thứ Bảy": 6, "Chủ Nhật": 7 };
        schedule.items.sort((a, b) => {
            const dA = dayOrder[a.dayOfWeek] || 99;
            const dB = dayOrder[b.dayOfWeek] || 99;
            if (dA !== dB) return dA - dB;
            return (a.time || "").localeCompare(b.time || "");
        });

        // Lưu vào LocalStorage
        StorageService.saveSchedule(schedule);

        // Lưu vết lịch sử
        AuditService.logChange(
            "AI_EXTRACT_SCHEDULE",
            `Bóc tách tự động bằng AI và nạp ${cleanItems.length} mục vào Lịch Tuần ${targetWeek}/${targetYear} (Chế độ: ${importMode === 'replace' ? 'Thay thế' : 'Thêm mới'})`,
            user ? user.fullName : "Super Admin"
        );

        // Đồng bộ lên VPS
        try {
            await StorageService.syncScheduleToVPS(schedule);
        } catch (e) {
            console.warn("VPS Sync Warning:", e);
        }

        sessionStorage.setItem("activeWeek", targetWeek);
        sessionStorage.setItem("activeYear", targetYear);
        sessionStorage.setItem("flashToast", JSON.stringify({
            message: `Đã nạp ${cleanItems.length} mục công tác vào Lịch Tuần ${targetWeek}/${targetYear}!`,
            type: "success"
        }));

        // Tự động tải lại trang hiện hành
        window.location.reload();
    },

    // =========================================================================
    // UTILS & TOAST
    // =========================================================================
    openModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.classList.add("show");
            modal.style.display = "flex";
            document.body.style.overflow = "hidden";
        }
    },

    closeModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.classList.remove("show");
            modal.style.display = "none";
            document.body.style.overflow = "";
        }
    },

    showToast(message, type = "info") {
        let container = document.getElementById("toastContainer");
        if (!container) {
            container = document.createElement("div");
            container.id = "toastContainer";
            container.className = "toast-container";
            document.body.appendChild(container);
        }

        const toast = document.createElement("div");
        toast.className = `toast toast-${type}`;
        toast.innerHTML = `
            <span>${type === 'success' ? '✅' : 'ℹ️'}</span>
            <span>${escapeHTML(message)}</span>
        `;
        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(100%)';
            toast.style.transition = 'all 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 3500);
    }
};

// Đăng ký App lên window toàn cục
if (typeof window !== "undefined") {
    window.App = App;
}

// Khởi chạy khi DOM sẵn sàng
document.addEventListener("DOMContentLoaded", () => {
    App.init();
});
