(function () {
      "use strict";

      const STORAGE_KEY = "mediagraphics_attendance_v1";
      const today = new Date();
      const todayKey = localDateKey(today);
      const seedStaff = [
        { id: "mg-001", firstName: "LUDOVIC", lastName: "", role: "Membre du personnel" },
        { id: "mg-002", firstName: "CLEMENCE", lastName: "", role: "Membre du personnel" },
        { id: "mg-003", firstName: "ARMANDO", lastName: "", role: "Membre du personnel" },
        { id: "mg-004", firstName: "CLARA", lastName: "", role: "Membre du personnel" },
        { id: "mg-005", firstName: "SOSSO", lastName: "", role: "Membre du personnel" },
        { id: "mg-006", firstName: "NZIE", lastName: "", role: "Membre du personnel" },
        { id: "mg-007", firstName: "ROSE", lastName: "", role: "Membre du personnel" }
      ];
      const icons = {
        grid: '<svg viewBox="0 0 20 20" fill="none"><rect x="3" y="3" width="5.5" height="5.5" rx="1" stroke="currentColor" stroke-width="1.5"/><rect x="11.5" y="3" width="5.5" height="5.5" rx="1" stroke="currentColor" stroke-width="1.5"/><rect x="3" y="11.5" width="5.5" height="5.5" rx="1" stroke="currentColor" stroke-width="1.5"/><rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1" stroke="currentColor" stroke-width="1.5"/></svg>',
        clock: '<svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.5"/><path d="M10 6v4l2.7 1.7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        users: '<svg viewBox="0 0 20 20" fill="none"><circle cx="7.5" cy="6.5" r="3" stroke="currentColor" stroke-width="1.5"/><path d="M2.5 16c.4-2.7 2.2-4 5-4s4.6 1.3 5 4M13 4a3 3 0 010 5.8M14 12c2 .2 3.2 1.5 3.5 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
        chart: '<svg viewBox="0 0 20 20" fill="none"><path d="M3 16.5h14M5 13V9m5 4V4m5 9V7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
        search: '<svg viewBox="0 0 20 20" fill="none"><circle cx="8.8" cy="8.8" r="5.5" stroke="currentColor" stroke-width="1.5"/><path d="m13 13 4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
      };

      function localDateKey(date) {
        return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
      }

      function loadData() {
        try {
          const saved = localStorage.getItem(STORAGE_KEY);
          if (!saved) return { staff: seedStaff, attendance: {}, activity: [] };
          const data = JSON.parse(saved);
          if (!data || !Array.isArray(data.staff) || !data.attendance || typeof data.attendance !== "object") {
            throw new Error("Les données enregistrées sont invalides.");
          }
          const legacyNames = ["Aïcha Diallo", "Moussa Traoré", "Fatou Koné", "Ibrahim Sow", "Mariama Camara", "Amadou Barry", "Kadidia Coulibaly", "Ousmane Ba"];
          const hasLegacySeed = data.staff.length === legacyNames.length &&
            data.staff.every(function (person) {
              return legacyNames.includes((person.firstName + " " + person.lastName).trim());
            });
          if (hasLegacySeed) {
            data.staff = seedStaff;
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
          }
          return { staff: data.staff, attendance: data.attendance, activity: Array.isArray(data.activity) ? data.activity : [] };
        } catch (error) {
          console.error("Impossible de charger les données locales :", error);
          return { staff: seedStaff, attendance: {}, activity: [] };
        }
      }

      let state = loadData();
      let currentPage = "dashboard";
      let attendanceFilter = "all";
      let attendanceDate = todayKey;
      let toastTimer;
      let currentUser = null;
      const demoStaffPassword = "MG-2026";
      const demoAdminPassword = "MG-Admin-2026";

      function saveData() {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (error) {
          console.error("Impossible d’enregistrer les données locales :", error);
          showToast("Enregistrement impossible dans ce navigateur.");
          throw error;
        }
      }

      function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, function (char) {
          return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
        });
      }

      function initials(person) {
        const firstInitial = person.firstName ? person.firstName.charAt(0) : "";
        const lastInitial = person.lastName ? person.lastName.charAt(0) : "";
        return (firstInitial + lastInitial).toUpperCase();
      }

      function fullName(person) {
        return [person.firstName, person.lastName].filter(Boolean).join(" ");
      }

      function niceDate(date) {
        return new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
      }

      function compactDate(dateString) {
        const parts = dateString.split("-");
        return parts.length === 3 ? parts[2] + "/" + parts[1] + "/" + parts[0] : dateString;
      }

      function isLateArrival(date) {
        return date.getHours() > 8 || (date.getHours() === 8 && date.getMinutes() > 0);
      }

      function getRecord(date, id) {
        const record = state.attendance[date] && state.attendance[date][id];
        if (!record) return { status: "pending", arrivalTime: "", departureTime: "" };
        const arrivalTime = record.arrivalTime || ((record.status === "present" || record.status === "late") ? record.time || "" : "");
        return {
          status: record.status || (arrivalTime ? "present" : "pending"),
          arrivalTime: arrivalTime,
          departureTime: record.departureTime || ""
        };
      }

      function countsFor(date) {
        const counts = { present: 0, late: 0, absent: 0, pending: 0 };
        state.staff.forEach(function (person) {
          const record = getRecord(date, person.id);
          const status = record.status === "pending" && record.arrivalTime ? "present" : record.status;
          if (Object.prototype.hasOwnProperty.call(counts, status)) counts[status] += 1;
          else counts.pending += 1;
        });
        return counts;
      }

      function showToast(message) {
        const el = document.getElementById("toast");
        el.textContent = message;
        el.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2600);
      }

      function recordActivity(person, action, time) {
        state.activity.unshift({ name: fullName(person), status: action, time: time, date: todayKey });
        state.activity = state.activity.slice(0, 8);
      }

      function registerAttendance(id, action) {
        const person = state.staff.find(function (item) { return item.id === id; });
        if (!person) return;
        if (!currentUser ||
            (currentUser.role === "staff" && (currentUser.id !== id || (action !== "arrival" && action !== "departure"))) ||
            (currentUser.role === "admin" && action !== "absent")) return;
        if (!state.attendance[todayKey]) state.attendance[todayKey] = {};
        const previous = state.attendance[todayKey][id] ? Object.assign({}, state.attendance[todayKey][id]) : null;
        const record = getRecord(todayKey, id);
        if (action === "absent" && (record.status !== "pending" || record.arrivalTime)) return;
        if (action === "arrival" && record.arrivalTime) {
          showToast("L’arrivée de " + fullName(person) + " est déjà enregistrée.");
          return;
        }
        if (action === "departure" && (!record.arrivalTime || record.departureTime)) {
          showToast(record.departureTime ? "Le départ est déjà enregistré." : "Enregistrez d’abord l’arrivée.");
          return;
        }
        const now = new Date();
        const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(now);
        const lateArrival = action === "arrival" && isLateArrival(now);
        const updatedRecord = {
          status: action === "absent" ? "absent" : action === "arrival" ? (lateArrival ? "late" : "present") : record.status,
          arrivalTime: action === "arrival" ? time : record.arrivalTime,
          departureTime: action === "departure" ? time : record.departureTime
        };
        state.attendance[todayKey][id] = updatedRecord;
        recordActivity(person, lateArrival ? "late-arrival" : action, time);
        try {
          saveData();
        } catch (_) {
          if (previous) state.attendance[todayKey][id] = previous;
          else delete state.attendance[todayKey][id];
          state.activity.shift();
          return;
        }
        render();
        const message = lateArrival ? "arrivée tardive enregistrée (présent) à " : action === "arrival" ? "arrivée enregistrée à " : action === "departure" ? "départ enregistré à " : "absence enregistrée à ";
        showToast(fullName(person) + " : " + message + time + ".");
      }

      function statusLabel(status) {
        return { present: "Présent", late: "En retard · présent", absent: "Absent", pending: "Non pointé" }[status] || "Non pointé";
      }

      function tableRows(date, search, filter) {
        const query = (search || "").trim().toLocaleLowerCase("fr");
        const people = state.staff.filter(function (person) {
          const matchesQuery = fullName(person).toLocaleLowerCase("fr").includes(query) || person.role.toLocaleLowerCase("fr").includes(query);
          const status = getRecord(date, person.id).status;
          return matchesQuery && (filter === "all" || status === filter);
        });
        if (!people.length) return '<tr><td class="table-empty" colspan="6">Aucun membre ne correspond à votre recherche.</td></tr>';
        return people.map(function (person) {
          const record = getRecord(date, person.id);
          const status = ["present", "late", "absent", "pending"].includes(record.status) ? record.status : "pending";
          const actions = date === todayKey
            ? (record.status === "pending" && !record.arrivalTime
              ? '<button class="row-action" data-attendance-action="absent" data-id="' + escapeHtml(person.id) + '">Marquer absent</button>'
              : '<span style="color:#a3aab4">Espace du membre</span>')
            : '<span style="color:#a3aab4">Lecture seule</span>';
          return '<tr><td><div class="person-cell"><div class="avatar">' + escapeHtml(initials(person)) + '</div><div><div class="person-name">' + escapeHtml(fullName(person)) + '</div><div class="person-role">' + escapeHtml(person.role) + '</div></div></div></td><td>' + escapeHtml(person.role) + '</td><td><span class="status ' + status + '">' + statusLabel(status) + '</span></td><td>' + (record.arrivalTime ? escapeHtml(record.arrivalTime) : "—") + '</td><td>' + (record.departureTime ? escapeHtml(record.departureTime) : "—") + '</td><td>' + actions + '</td></tr>';
        }).join("");
      }

      function staffRows(search) {
        const query = (search || "").trim().toLocaleLowerCase("fr");
        const people = state.staff.filter(function (person) {
          return fullName(person).toLocaleLowerCase("fr").includes(query) || person.role.toLocaleLowerCase("fr").includes(query);
        });
        if (!people.length) return '<tr><td class="table-empty" colspan="4">Aucun membre ne correspond à votre recherche.</td></tr>';
        return people.map(function (person) {
          return '<tr><td><div class="person-cell"><div class="avatar">' + escapeHtml(initials(person)) + '</div><div><div class="person-name">' + escapeHtml(fullName(person)) + '</div><div class="person-role">ID ' + escapeHtml(person.id) + '</div></div></div></td><td>' + escapeHtml(person.role) + '</td><td><span class="status present">Actif</span></td><td><button class="row-action" data-remove="' + escapeHtml(person.id) + '" aria-label="Retirer ' + escapeHtml(fullName(person)) + '">Retirer</button></td></tr>';
        }).join("");
      }

      function attendanceTable(date, search, filter) {
        return '<div class="panel section-panel"><div class="panel-head"><div><div class="panel-title">Registre des présences</div><div class="panel-caption">Pointage de l’équipe pour le ' + compactDate(date) + '</div></div><button class="secondary-btn" data-export="attendance">Exporter CSV</button></div><div class="section-toolbar"><div class="search-wrap">' + icons.search + '<input class="search" id="attendanceSearch" type="search" placeholder="Rechercher un membre…" value="' + escapeHtml(search || "") + '"></div><div class="toolbar-group"><input class="date-input" id="attendanceDate" type="date" value="' + escapeHtml(date) + '" aria-label="Choisir une date"><select class="select" id="attendanceFilter" aria-label="Filtrer par statut"><option value="all"' + (filter === "all" ? " selected" : "") + '>Tous les statuts</option><option value="present"' + (filter === "present" ? " selected" : "") + '>Présent</option><option value="late"' + (filter === "late" ? " selected" : "") + '>En retard</option><option value="absent"' + (filter === "absent" ? " selected" : "") + '>Absent</option><option value="pending"' + (filter === "pending" ? " selected" : "") + '>Non pointé</option></select></div></div><div class="table-wrap"><table><thead><tr><th>Membre</th><th>Service</th><th>Statut</th><th>Arrivée</th><th>Départ</th><th>Action</th></tr></thead><tbody id="attendanceRows">' + tableRows(date, search, filter) + '</tbody></table></div></div>';
      }

      function overviewPanel(counts, total) {
        const marked = counts.present + counts.late + counts.absent;
        const rate = total ? Math.round(marked / total * 100) : 0;
        return '<section class="panel"><div class="panel-head"><div><div class="panel-title">État du pointage</div><div class="panel-caption">Avancement de l’équipe aujourd’hui</div></div><span class="stat-icon blue">' + icons.chart + '</span></div><div class="attendance-overview"><div class="progress-head"><span>Pointage effectué</span><strong>' + rate + '%</strong></div><div class="progress"><span style="width:' + rate + '%"></span></div><div class="overview-legend"><div class="legend-item"><span class="legend-label"><i class="legend-dot green"></i>À l’heure</span><span class="legend-value">' + counts.present + '</span></div><div class="legend-item"><span class="legend-label"><i class="legend-dot amber"></i>En retard · présents</span><span class="legend-value">' + counts.late + '</span></div><div class="legend-item"><span class="legend-label"><i class="legend-dot red"></i>Absents</span><span class="legend-value">' + counts.absent + '</span></div><div class="legend-item"><span class="legend-label"><i class="legend-dot gray"></i>Non pointés</span><span class="legend-value">' + counts.pending + '</span></div></div></div></section>';
      }

      function dashboard() {
        const counts = countsFor(todayKey);
        const total = state.staff.length;
        const marked = counts.present + counts.late + counts.absent;
        const activities = state.activity.filter(function (item) { return item.date === todayKey; }).slice(0, 4);
        const activityContent = activities.length ? activities.map(function (item) {
          const words = { arrival: "a signalé son arrivée", "late-arrival": "a signalé son arrivée en retard (présent)", departure: "a signalé son départ", absent: "a été marqué absent", present: "a été marqué présent", late: "a été marqué en retard (présent)" };
          return '<div class="activity-item"><div class="activity-dot">MG</div><div><div class="activity-copy"><strong>' + escapeHtml(item.name) + '</strong> ' + (words[item.status] || "a été mis à jour") + (item.time ? " à " + escapeHtml(item.time) : "") + '.</div><div class="activity-time">Aujourd’hui</div></div></div>';
        }).join("") : '<div class="simple-empty" style="padding:20px 0">Les modifications de pointage apparaîtront ici.</div>';
        const confirmedPresence = counts.present + counts.late;
        return '<div class="stats"><div class="stat-card"><div class="stat-top">Effectif total<span class="stat-icon blue">' + icons.users + '</span></div><div class="stat-value">' + total + '</div><div class="stat-foot">Membres du personnel</div></div><div class="stat-card"><div class="stat-top">Présences confirmées<span class="stat-icon green">' + icons.clock + '</span></div><div class="stat-value">' + confirmedPresence + '</div><div class="stat-foot">Présents et en retard</div></div><div class="stat-card"><div class="stat-top">En retard<span class="stat-icon amber">' + icons.clock + '</span></div><div class="stat-value">' + counts.late + '</div><div class="stat-foot">Présence confirmée</div></div><div class="stat-card"><div class="stat-top">Absents<span class="stat-icon red">' + icons.users + '</span></div><div class="stat-value">' + counts.absent + '</div><div class="stat-foot">' + counts.pending + ' non pointé(s)</div></div></div><div class="dashboard-grid"><div><section class="panel"><div class="panel-head"><div><div class="panel-title">Présences du jour</div><div class="panel-caption">' + escapeHtml(niceDate(today)) + ' · ' + marked + ' / ' + total + ' pointé(s)</div></div><button class="text-btn" data-go="attendance">Voir le registre →</button></div><div class="filter-bar"><div class="search-wrap">' + icons.search + '<input class="search" id="dashboardSearch" type="search" placeholder="Rechercher un membre…"></div><select class="select" id="dashboardFilter" aria-label="Filtrer par statut"><option value="all">Tous les statuts</option><option value="present">Présent</option><option value="late">En retard</option><option value="absent">Absent</option><option value="pending">Non pointé</option></select></div><div class="table-wrap"><table><thead><tr><th>Membre</th><th>Service</th><th>Statut</th><th>Arrivée</th><th>Départ</th><th>Action administrateur</th></tr></thead><tbody id="dashboardRows">' + tableRows(todayKey, "", "all") + '</tbody></table></div></section></div><div>' + overviewPanel(counts, total) + '<section class="panel activity-panel"><div class="panel-head"><div><div class="panel-title">Activité récente</div><div class="panel-caption">Dernières mises à jour</div></div></div><div class="activity-list">' + activityContent + '</div></section></div></div><div class="notice">Chaque membre se connecte à son espace pour signaler ses horaires. Les données de cette maquette restent enregistrées sur ce navigateur.</div>';
      }

      function memberPage() {
        const person = state.staff.find(function (item) { return item.id === currentUser.id; });
        if (!person) return '<div class="member-content"><div class="notice">Ce compte n’est plus dans la liste du personnel. Veuillez vous reconnecter.</div><button class="secondary-btn" data-logout>Déconnexion</button></div>';
        const record = getRecord(todayKey, person.id);
        let nextAction = "";
        let actionLabel = "";
        if (!record.arrivalTime) {
          nextAction = "arrival";
          actionLabel = "Signaler mon arrivée";
        } else if (!record.departureTime) {
          nextAction = "departure";
          actionLabel = "Signaler mon départ";
        }
        const statusText = record.departureTime ? "Journée terminée" : record.status === "late" ? "En retard · présence confirmée" : record.arrivalTime ? "Présence enregistrée" : "En attente de votre arrivée";
        const statusTone = record.status === "late" ? "amber" : record.arrivalTime ? "green" : "blue";
        const historyDates = Object.keys(state.attendance).filter(function (date) {
          return state.attendance[date] && state.attendance[date][person.id];
        }).sort().reverse().slice(0, 7);
        const historyRows = historyDates.length ? historyDates.map(function (date) {
          const entry = getRecord(date, person.id);
          return '<tr><td>' + compactDate(date) + '</td><td>' + statusLabel(entry.status) + '</td><td>' + (entry.arrivalTime || "—") + '</td><td>' + (entry.departureTime || "—") + '</td></tr>';
        }).join("") : '<tr><td class="table-empty" colspan="4">Aucun historique de présence pour le moment.</td></tr>';
        return '<header class="member-topbar"><div class="brand"><img class="brand-logo" src="assets/media-graphics-logo.jpg" alt="Logo MEDIA GRAPHICS"></div><button class="secondary-btn" data-logout>Déconnexion</button></header><main class="member-content"><div class="member-greeting"><div class="eyebrow">Mon espace personnel · ' + escapeHtml(person.id) + '</div><h1>Bonjour, ' + escapeHtml(person.firstName) + ' 👋</h1><div class="subtitle">' + escapeHtml(person.role) + ' · ' + escapeHtml(niceDate(today)) + '</div></div><div class="member-grid"><section class="panel check-panel"><div class="panel-title">Mon pointage aujourd’hui</div><div class="panel-caption">À 08:00 ou avant : à l’heure. Après 08:00 : en retard, mais présent.</div><div class="check-status"><span class="stat-icon ' + statusTone + '">' + icons.clock + '</span><div><strong>' + statusText + '</strong><span>Arrivée : ' + (record.arrivalTime || "—") + ' · Départ : ' + (record.departureTime || "—") + '</span></div></div>' + (nextAction ? '<button class="primary-btn check-button" data-personal-action="' + nextAction + '">' + actionLabel + '</button>' : '<span class="status present">Pointage complet</span>') + '</section><section class="panel check-panel"><div class="panel-title">Mon profil</div><div class="panel-caption">Compte membre du personnel</div><div class="overview-legend"><div class="legend-item"><span class="legend-label">Nom</span><span class="legend-value">' + escapeHtml(person.firstName + " " + person.lastName) + '</span></div><div class="legend-item"><span class="legend-label">Identifiant</span><span class="legend-value">' + escapeHtml(person.id) + '</span></div><div class="legend-item"><span class="legend-label">Poste</span><span class="legend-value">' + escapeHtml(person.role) + '</span></div></div></section></div><section class="panel member-history"><div class="panel-head"><div><div class="panel-title">Mon historique</div><div class="panel-caption">Mes derniers pointages enregistrés</div></div></div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Statut</th><th>Arrivée</th><th>Départ</th></tr></thead><tbody>' + historyRows + '</tbody></table></div></section><div class="notice member-note">Maquette frontend : votre compte et les horaires sont stockés localement dans ce navigateur. La connexion ne protège pas les données comme le ferait un serveur sécurisé.</div></main>';
      }

      function staffPage() {
        return '<div class="panel section-panel"><div class="panel-head"><div><div class="panel-title">Équipe MEDIA GRAPHICS</div><div class="panel-caption">' + state.staff.length + ' membre(s) enregistré(s)</div></div><button class="secondary-btn" data-export="staff">Exporter CSV</button></div><div class="section-toolbar"><div class="search-wrap">' + icons.search + '<input class="search" id="staffSearch" type="search" placeholder="Rechercher par nom ou poste…"></div><span style="color:#929ba7;font-size:11px">Accès administrateur · Vue complète</span></div><div class="table-wrap"><table><thead><tr><th>Membre</th><th>Poste / service</th><th>Statut</th><th>Gestion</th></tr></thead><tbody id="staffRows">' + staffRows("") + '</tbody></table></div></div><div class="notice">Les membres affichés sont des exemples de démonstration. Ajoutez, retirez ou remplacez ces informations selon l’équipe réelle.</div>';
      }

      function reportsPage() {
        const counts = countsFor(todayKey);
        const rate = state.staff.length ? Math.round((counts.present + counts.late) / state.staff.length * 100) : 0;
        return '<div class="report-cards"><div class="report-card"><span>Effectif actuel</span><strong>' + state.staff.length + '</strong></div><div class="report-card"><span>Présence confirmée aujourd’hui</span><strong>' + (counts.present + counts.late) + '</strong></div><div class="report-card"><span>Taux de présence du jour</span><strong>' + rate + '%</strong></div></div><div class="panel section-panel"><div class="panel-head"><div><div class="panel-title">Rapport journalier</div><div class="panel-caption">Synthèse du ' + escapeHtml(niceDate(today)) + '</div></div><button class="secondary-btn" data-export="attendance">Exporter CSV</button></div><div class="attendance-overview"><div class="overview-legend"><div class="legend-item"><span class="legend-label"><i class="legend-dot green"></i>Présents</span><span class="legend-value">' + counts.present + '</span></div><div class="legend-item"><span class="legend-label"><i class="legend-dot amber"></i>En retard</span><span class="legend-value">' + counts.late + '</span></div><div class="legend-item"><span class="legend-label"><i class="legend-dot red"></i>Absents</span><span class="legend-value">' + counts.absent + '</span></div><div class="legend-item"><span class="legend-label"><i class="legend-dot gray"></i>Non pointés</span><span class="legend-value">' + counts.pending + '</span></div></div></div></div><div class="notice">Les rapports couvrent les données enregistrées sur ce navigateur. Un historique partagé ou un export mensuel nécessitera un backend.</div>';
      }

      function updateHeader() {
        const titles = {
          dashboard: ["Vue d’ensemble", "Bonjour, Administrateur 👋", "Voici le résumé de l’activité de votre équipe aujourd’hui.", "Tableau de bord"],
          attendance: ["Suivi quotidien", "Registre des présences", "Consultez et mettez à jour les présences de toute l’équipe.", "Présences"],
          staff: ["Gestion de l’équipe", "Personnel", "Consultez et gérez les membres de MEDIA GRAPHICS.", "Personnel"],
          reports: ["Analyse de l’activité", "Rapports", "Une synthèse claire du pointage de votre équipe.", "Rapports"]
        };
        const selected = titles[currentPage];
        document.getElementById("eyebrow").textContent = selected[0];
        document.getElementById("pageTitle").textContent = selected[1];
        document.getElementById("pageSubtitle").textContent = selected[2];
        document.getElementById("breadcrumb").textContent = selected[3];
        const action = document.getElementById("headingAction");
        action.style.display = currentPage === "staff" || currentPage === "dashboard" ? "inline-flex" : "none";
      }

      function render() {
        if (!currentUser) return;
        if (currentUser.role === "staff") {
          document.getElementById("appShell").hidden = true;
          document.getElementById("memberSpace").hidden = false;
          document.getElementById("memberSpace").innerHTML = memberPage();
          return;
        }
        document.getElementById("memberSpace").hidden = true;
        document.getElementById("appShell").hidden = false;
        updateHeader();
        const pageContent = document.getElementById("pageContent");
        if (currentPage === "dashboard") pageContent.innerHTML = dashboard();
        if (currentPage === "attendance") pageContent.innerHTML = attendanceTable(attendanceDate, "", attendanceFilter);
        if (currentPage === "staff") pageContent.innerHTML = staffPage();
        if (currentPage === "reports") pageContent.innerHTML = reportsPage();
        document.querySelectorAll(".nav-item").forEach(function (item) {
          item.classList.toggle("active", item.dataset.page === currentPage);
        });
      }

      function openModal() {
        document.getElementById("formError").textContent = "";
        document.getElementById("memberModal").classList.add("open");
        document.getElementById("firstName").focus();
      }

      function closeModal() {
        document.getElementById("memberModal").classList.remove("open");
        document.getElementById("memberForm").reset();
      }

      function exportCsv(kind) {
        const rows = kind === "staff"
          ? [["ID", "Prénom", "Nom", "Poste"], ...state.staff.map(function (person) { return [person.id, person.firstName, person.lastName, person.role]; })]
          : [["Date", "ID", "Membre", "Poste", "Statut", "Arrivée", "Départ"], ...state.staff.map(function (person) {
              const record = getRecord(currentPage === "attendance" ? attendanceDate : todayKey, person.id);
              return [currentPage === "attendance" ? attendanceDate : todayKey, person.id, fullName(person), person.role, statusLabel(record.status), record.arrivalTime, record.departureTime];
            })];
        const csv = "\uFEFF" + rows.map(function (row) {
          return row.map(function (value) { return '"' + String(value).replace(/"/g, '""') + '"'; }).join(";");
        }).join("\r\n");
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = "media-graphics-" + kind + "-" + todayKey + ".csv";
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        showToast("Export CSV téléchargé.");
      }

      function logout() {
        currentUser = null;
        document.getElementById("appShell").hidden = true;
        document.getElementById("memberSpace").hidden = true;
        document.getElementById("loginScreen").hidden = false;
        document.getElementById("loginForm").reset();
        document.getElementById("loginError").textContent = "";
      }

      document.getElementById("loginForm").addEventListener("submit", function (event) {
        event.preventDefault();
        const role = document.getElementById("loginRole").value;
        const username = document.getElementById("loginId").value.trim();
        const password = document.getElementById("loginPassword").value;
        if (role === "admin") {
          if (username.toLocaleLowerCase("fr") !== "admin" || password !== demoAdminPassword) {
            document.getElementById("loginError").textContent = "Identifiant ou mot de passe administrateur incorrect.";
            return;
          }
          currentUser = { role: "admin" };
        } else {
          const person = state.staff.find(function (item) { return item.id.toLocaleLowerCase("fr") === username.toLocaleLowerCase("fr"); });
          if (!person || password !== demoStaffPassword) {
            document.getElementById("loginError").textContent = "Identifiant ou mot de passe incorrect.";
            return;
          }
          currentUser = { role: "staff", id: person.id };
        }
        document.getElementById("loginScreen").hidden = true;
        document.getElementById("loginError").textContent = "";
        render();
      });

      document.getElementById("loginRole").addEventListener("change", function (event) {
        const isAdmin = event.target.value === "admin";
        document.getElementById("loginId").placeholder = isAdmin ? "admin" : "Ex. mg-001";
      });
      document.getElementById("adminLogout").addEventListener("click", logout);
      document.getElementById("memberSpace").addEventListener("click", function (event) {
        const logoutButton = event.target.closest("[data-logout]");
        if (logoutButton) {
          logout();
          return;
        }
        const personalAction = event.target.closest("[data-personal-action]");
        if (personalAction && currentUser && currentUser.role === "staff") {
          registerAttendance(currentUser.id, personalAction.dataset.personalAction);
        }
      });

      document.querySelectorAll(".nav-item").forEach(function (item) {
        item.querySelector(".nav-icon").innerHTML = icons[item.querySelector(".nav-icon").dataset.icon];
        item.addEventListener("click", function () {
          currentPage = item.dataset.page;
          document.getElementById("sidebar").classList.remove("open");
          render();
        });
      });
      document.getElementById("topDate").textContent = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(today);
      document.getElementById("headingAction").addEventListener("click", openModal);
      document.getElementById("mobileMenu").addEventListener("click", function () { document.getElementById("sidebar").classList.toggle("open"); });
      document.getElementById("closeModal").addEventListener("click", closeModal);
      document.getElementById("cancelModal").addEventListener("click", closeModal);
      document.getElementById("memberModal").addEventListener("click", function (event) {
        if (event.target.id === "memberModal") closeModal();
      });

      document.getElementById("memberForm").addEventListener("submit", function (event) {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const firstName = String(formData.get("firstName") || "").trim();
        const lastName = String(formData.get("lastName") || "").trim();
        const role = String(formData.get("role") || "").trim();
        if (!firstName || !lastName || !role) {
          document.getElementById("formError").textContent = "Veuillez renseigner tous les champs.";
          return;
        }
        if (state.staff.some(function (person) { return person.firstName.toLocaleLowerCase("fr") === firstName.toLocaleLowerCase("fr") && person.lastName.toLocaleLowerCase("fr") === lastName.toLocaleLowerCase("fr"); })) {
          document.getElementById("formError").textContent = "Ce membre figure déjà dans l’équipe.";
          return;
        }
        const nextId = "mg-" + String(Date.now());
        state.staff.push({ id: nextId, firstName: firstName, lastName: lastName, role: role });
        try {
          saveData();
        } catch (_) {
          state.staff = state.staff.filter(function (person) { return person.id !== nextId; });
          return;
        }
        closeModal();
        render();
        showToast("Membre ajouté à l’équipe.");
      });

      document.getElementById("pageContent").addEventListener("click", function (event) {
        const attendanceAction = event.target.closest("[data-attendance-action]");
        if (attendanceAction) {
          registerAttendance(attendanceAction.dataset.id, attendanceAction.dataset.attendanceAction);
          return;
        }
        const go = event.target.closest("[data-go]");
        if (go) {
          currentPage = go.dataset.go;
          render();
          return;
        }
        const remove = event.target.closest("[data-remove]");
        if (remove) {
          const person = state.staff.find(function (item) { return item.id === remove.dataset.remove; });
          if (!person || !window.confirm("Retirer " + fullName(person) + " de la liste du personnel ?")) return;
          state.staff = state.staff.filter(function (item) { return item.id !== person.id; });
          Object.keys(state.attendance).forEach(function (date) {
            if (state.attendance[date]) delete state.attendance[date][person.id];
          });
          try { saveData(); } catch (_) { return; }
          render();
          showToast("Membre retiré de l’équipe.");
          return;
        }
        const exportButton = event.target.closest("[data-export]");
        if (exportButton) exportCsv(exportButton.dataset.export);
      });

      document.getElementById("pageContent").addEventListener("input", function (event) {
        if (event.target.id === "dashboardSearch") {
          const filter = document.getElementById("dashboardFilter").value;
          document.getElementById("dashboardRows").innerHTML = tableRows(todayKey, event.target.value, filter);
        }
        if (event.target.id === "attendanceSearch") {
          document.getElementById("attendanceRows").innerHTML = tableRows(attendanceDate, event.target.value, attendanceFilter);
        }
        if (event.target.id === "staffSearch") {
          document.getElementById("staffRows").innerHTML = staffRows(event.target.value);
        }
      });
      document.getElementById("pageContent").addEventListener("change", function (event) {
        if (event.target.id === "dashboardFilter") {
          const search = document.getElementById("dashboardSearch").value;
          document.getElementById("dashboardRows").innerHTML = tableRows(todayKey, search, event.target.value);
        }
        if (event.target.id === "attendanceFilter") {
          attendanceFilter = event.target.value;
          const search = document.getElementById("attendanceSearch").value;
          document.getElementById("attendanceRows").innerHTML = tableRows(attendanceDate, search, attendanceFilter);
        }
        if (event.target.id === "attendanceDate") {
          attendanceDate = event.target.value || todayKey;
          const search = document.getElementById("attendanceSearch").value;
          document.getElementById("pageContent").innerHTML = attendanceTable(attendanceDate, search, attendanceFilter);
        }
      });

      render();

      const installButton = document.getElementById("installApp");
      const installHelp = document.getElementById("installHelp");
      let deferredInstallPrompt = null;

      window.addEventListener("beforeinstallprompt", function (event) {
        event.preventDefault();
        deferredInstallPrompt = event;
        installButton.hidden = false;
      });

      installButton.addEventListener("click", function () {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        deferredInstallPrompt.userChoice.finally(function () {
          deferredInstallPrompt = null;
          installButton.hidden = true;
        });
      });

      window.addEventListener("appinstalled", function () {
        deferredInstallPrompt = null;
        installButton.hidden = true;
        showToast("Application installée.");
      });

      const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
      if (isIos && !isStandalone) installHelp.hidden = false;

      if ("serviceWorker" in navigator &&
          (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
        window.addEventListener("load", function () {
          navigator.serviceWorker.register("./service-worker.js").catch(function (error) {
            console.error("Impossible d’enregistrer le mode hors ligne :", error);
          });
        });
      }
    }());
