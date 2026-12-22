/**
 * Prisma Seed — data sintetis Makromedia Integrated System.
 * Setiap tabel diisi ±30 baris data sintetis (kecuali tabel singleton setting).
 * Jalankan: pnpm db:seed   (atau  pnpm prisma db seed)
 */
import {
  PrismaClient,
  RoleUser,
  StatusProyek,
  StatusTask,
  StatusQuotation,
  StatusInvoice,
  StatusBiaya,
  KategoriProyek,
  Gender,
  ManpowerType,
  ProjectLinkType,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash } from 'crypto';

const prisma = new PrismaClient();

const pick = <T>(arr: T[], i: number): T => arr[i % arr.length];

/** Format deret ID/faktur agar sama panjang. */
const num = (i: number, width = 3): string => String(i + 1).padStart(width, '0');

/** Nomor telepon sintetis (unik per index, format 08xx…). */
function phone(i: number): string {
  return '0' + String(8110000000 + i * 1379);
}

/** Nomor telepon kantor (021…). */
function officePhone(i: number): string {
  return '0' + String(210000000 + i * 17);
}

/** Hash token SHA-256 palsu (64 hex) yang deterministik. */
function fakeHash(i: number): string {
  return createHash('sha256').update(`refresh-token-${i}`).digest('hex');
}

const POSITIONS = [
  'Creative Director', 'Corporate Director', 'Senior Videographer', 'Cameraman',
  'Video Editor', 'Audio Engineer', 'Drone Pilot', 'Lighting Specialist',
  'Photographer', 'Graphic Designer', 'Motion Designer', 'Sound Designer',
  'Production Assistant', 'Line Producer', 'Script Writer', 'Storyboard Artist',
  'Art Director', 'Wardrobe Stylist', 'Makeup Artist', 'Gaffer', 'Grip',
  'DIT Technician', 'Colorist', 'VFX Artist', 'Animator', 'Copywriter',
  'Project Coordinator', 'Account Executive', 'Finance Staff', 'Stage Manager',
];

const SKILLS = [
  'Videography', 'Color Grading', 'Cinematography', 'Audio Engineering', 'Editing',
  'Drone Operation', 'Photography', 'Lighting Design', 'Motion Graphics', 'Sound Design',
  'Script Writing', 'Storyboarding', 'Art Direction', 'VFX', 'Animation',
  'Live Streaming', 'Event Production', 'Wedding Cinematography', 'Documentary', 'Commercial Production',
  'Color Correction', 'Audio Mastering', 'ADR', 'Foley', 'Casting',
  'Location Scouting', 'Set Design', 'Props', 'Broadcast', 'Multi-cam Directing',
];

const COST_CATEGORIES = [
  'Fee SDM Internal', 'Fee SDM Eksternal', 'Transportasi Kru', 'Akomodasi Kru', 'Konsumsi Kru',
  'Sewa Kamera', 'Sewa Lensa', 'Sewa Lighting', 'Sewa Audio', 'Sewa Drone',
  'Sewa Lokasi', 'Talent Fee', 'Honor Narasumber', 'Desain Grafis', 'Editing Video',
  'Motion Graphics', 'Color Grading', 'Sound Mixing', 'Wardrobe & Makeup', 'Props & Dekorasi',
  'Percetakan', 'Merchandising', 'Lisensi Musik', 'Asuransi Produksi', 'Perizinan & Legal',
  'Transportasi Talent', 'Post-Production', 'Dokumentasi', 'Biaya Tak Terduga', 'Craft & Parking',
];

const COMPANIES = [
  'Telkomsel', 'Bank Mandiri', 'Pertamina', 'Unilever Indonesia', 'Indosat Ooredoo',
  'Tokopedia', 'Gojek', 'Traveloka', 'Sinar Mas', 'Gudang Garam',
  'Kalbe Farma', 'Mayora Indah', 'Wijaya Karya', 'Astra International', 'Garuda Indonesia',
  'Bank BCA', 'Pegadaian', 'Telkom Indonesia', 'Bukalapak', 'Blibli',
  'Danone Indonesia', 'Frisian Flag', 'Wings Group', 'Paragon (Wardah)', 'Erajaya',
  'Sinar Sosro', 'Japfa Comfeed', 'Pupuk Indonesia', 'Semen Indonesia', 'PLN',
];

const PIC_NAMES = [
  'Andi Wijaya', 'Bella Hartono', 'Candra Putra', 'Dewi Saraswati', 'Eko Prasetyo',
  'Fitri Amelia', 'Gilang Ramadhan', 'Hana Safitri', 'Irfan Maulana', 'Jihan Nabila',
  'Kevin Ardian', 'Luna Maharani', 'Michael Gunawan', 'Nadia Puspita', 'Oscar Simanjuntak',
  'Patricia Lim', 'Rizky Fauzan', 'Sandra Kartika', 'Tio Saputra', 'Utami Rahayu',
  'Vito Anggara', 'Winda Puspasari', 'Yusuf Hidayat', 'Zaskia Putri', 'Aldi Firmansyah',
  'Bunga Citra', 'Dafa Alfarizi', 'Elsa Nurjanah', 'Fikri Ramadhan', 'Gendis Ayu',
];

const MANPOWER = [
  'Andy Setiawan', 'Krismanegara', 'Bambang Prasetyo', 'Rina Kartika', 'Surya Wijaya',
  'Devi Lestari', 'Hendra Gunawan', 'Maya Safitri', 'Rudi Hartono', 'Sinta Nurjanah',
  'Agus Prayoga', 'Laila Maharani', 'Dedi Kurniawan', 'Nia Ramadhani', 'Ferry Irawan',
  'Vina Andriani', 'Galih Sanjaya', 'Ratih Kumalasari', 'Yoga Pratama', 'Intan Permatasari',
  'Bayu Saputra', 'Aulia Rahmawati', 'Dimas Ardiansyah', 'Fitri Handayani', 'Rahmat Hidayat',
  'Risma Dewanti', 'Eka Firmansyah', 'Tiara Anggraini', 'Fahmi Maulana', 'Sekar Arum',
];

const EMPLOYMENT_STATUSES = ['FULLTIME', 'FULLTIME', 'PART_TIME', 'FREELANCE', 'INTERNSHIP'];

const USER_SEED: ReadonlyArray<{ name: string; email: string; role: RoleUser; pos: string }> = [
  { name: 'Direktur Utama', email: 'direktur@makromedia.id', role: RoleUser.DIREKTUR, pos: 'Corporate Director' },
  { name: 'Finance Officer', email: 'finance@makromedia.id', role: RoleUser.FINANCE, pos: 'Finance Staff' },
  { name: 'Sales Executive', email: 'sales@makromedia.id', role: RoleUser.SALES, pos: 'Account Executive' },
  { name: 'Project Manager', email: 'pm@makromedia.id', role: RoleUser.PROJECT_MANAGER, pos: 'Project Coordinator' },
  { name: 'Production Lead', email: 'produksi@makromedia.id', role: RoleUser.PRODUKSI, pos: 'Senior Videographer' },
  { name: 'Andi Prasetyo', email: 'andi@makromedia.id', role: RoleUser.PROJECT_MANAGER, pos: 'Project Coordinator' },
  { name: 'Budi Santoso', email: 'budi.santoso@makromedia.id', role: RoleUser.PRODUKSI, pos: 'Cameraman' },
  { name: 'Citra Lestari', email: 'citra.lestari@makromedia.id', role: RoleUser.SALES, pos: 'Account Executive' },
  { name: 'Dewi Anggraini', email: 'dewi.anggraini@makromedia.id', role: RoleUser.FINANCE, pos: 'Finance Staff' },
  { name: 'Eko Nugroho', email: 'eko.nugroho@makromedia.id', role: RoleUser.PRODUKSI, pos: 'Video Editor' },
  { name: 'Fajar Ramadhan', email: 'fajar.ramadhan@makromedia.id', role: RoleUser.PROJECT_MANAGER, pos: 'Project Coordinator' },
  { name: 'Gita Puspita', email: 'gita.puspita@makromedia.id', role: RoleUser.SALES, pos: 'Account Executive' },
  { name: 'Hadi Wibowo', email: 'hadi.wibowo@makromedia.id', role: RoleUser.PRODUKSI, pos: 'Audio Engineer' },
  { name: 'Indah Permata', email: 'indah.permata@makromedia.id', role: RoleUser.FINANCE, pos: 'Finance Staff' },
  { name: 'Joko Susilo', email: 'joko.susilo@makromedia.id', role: RoleUser.PRODUKSI, pos: 'Drone Pilot' },
  { name: 'Kartika Sari', email: 'kartika.sari@makromedia.id', role: RoleUser.SALES, pos: 'Account Executive' },
  { name: 'Luthfi Hakim', email: 'luthfi.hakim@makromedia.id', role: RoleUser.PRODUKSI, pos: 'Lighting Specialist' },
  { name: 'Mega Utami', email: 'mega.utami@makromedia.id', role: RoleUser.PRODUKSI, pos: 'Photographer' },
  { name: 'Naufal Rizki', email: 'naufal.rizki@makromedia.id', role: RoleUser.PROJECT_MANAGER, pos: 'Project Coordinator' },
  { name: 'Oki Setiawan', email: 'oki.setiawan@makromedia.id', role: RoleUser.PRODUKSI, pos: 'Production Assistant' },
  { name: 'Putri Ayu', email: 'putri.ayu@makromedia.id', role: RoleUser.FINANCE, pos: 'Finance Staff' },
  { name: 'Rangga Saputra', email: 'rangga.saputra@makromedia.id', role: RoleUser.SALES, pos: 'Account Executive' },
  { name: 'Sari Indah', email: 'sari.indah@makromedia.id', role: RoleUser.PRODUKSI, pos: 'DIT Technician' },
  { name: 'Taufik Hidayat', email: 'taufik.hidayat@makromedia.id', role: RoleUser.PROJECT_MANAGER, pos: 'Project Coordinator' },
  { name: 'Umar Said', email: 'umar.said@makromedia.id', role: RoleUser.PRODUKSI, pos: 'Stage Manager' },
  { name: 'Vina Oktaviani', email: 'vina.oktaviani@makromedia.id', role: RoleUser.SALES, pos: 'Account Executive' },
  { name: 'Wahyu Kurniawan', email: 'wahyu.kurniawan@makromedia.id', role: RoleUser.PRODUKSI, pos: 'Gaffer' },
  { name: 'Yuni Astuti', email: 'yuni.astuti@makromedia.id', role: RoleUser.FINANCE, pos: 'Finance Staff' },
  { name: 'Zaki Mubarok', email: 'zaki.mubarok@makromedia.id', role: RoleUser.PROJECT_MANAGER, pos: 'Project Coordinator' },
  { name: 'Aditya Mahendra', email: 'aditya.mahendra@makromedia.id', role: RoleUser.DIREKTUR, pos: 'Creative Director' },
];

const PROJECTS: ReadonlyArray<{ name: string; category: KategoriProyek; status: StatusProyek }> = [
  { name: 'Annual Summit Livestream 2026', category: KategoriProyek.EVENT, status: StatusProyek.ACTIVE },
  { name: 'Corporate Profile Video 2025', category: KategoriProyek.CORPORATE_VIDEO, status: StatusProyek.COMPLETED },
  { name: 'Wedding Cinematic - Bali', category: KategoriProyek.WEDDING, status: StatusProyek.ACTIVE },
  { name: 'Short Film Production - Senja', category: KategoriProyek.FILM_PRODUCTION, status: StatusProyek.ON_HOLD },
  { name: 'Product Launch Event', category: KategoriProyek.EVENT, status: StatusProyek.COMPLETED },
  { name: 'Company Anniversary Gala', category: KategoriProyek.EVENT, status: StatusProyek.DRAFT },
  { name: 'TV Commercial - Kopi Nusantara', category: KategoriProyek.CORPORATE_VIDEO, status: StatusProyek.ACTIVE },
  { name: 'Wedding Documentary - Jogja', category: KategoriProyek.WEDDING, status: StatusProyek.COMPLETED },
  { name: 'Feature Documentary - Lestari', category: KategoriProyek.FILM_PRODUCTION, status: StatusProyek.ACTIVE },
  { name: 'Internal Training Video', category: KategoriProyek.CORPORATE_VIDEO, status: StatusProyek.COMPLETED },
  { name: 'Music Festival Coverage', category: KategoriProyek.EVENT, status: StatusProyek.COMPLETED },
  { name: 'Wedding Highlight - Bandung', category: KategoriProyek.WEDDING, status: StatusProyek.DRAFT },
  { name: 'Brand Activation Roadshow', category: KategoriProyek.EVENT, status: StatusProyek.ON_HOLD },
  { name: 'CSR Campaign Video', category: KategoriProyek.CORPORATE_VIDEO, status: StatusProyek.COMPLETED },
  { name: 'Film Pendek - Halaman', category: KategoriProyek.FILM_PRODUCTION, status: StatusProyek.COMPLETED },
  { name: 'Pre-wedding Cinematic', category: KategoriProyek.WEDDING, status: StatusProyek.ACTIVE },
  { name: 'Corporate Webinar Series', category: KategoriProyek.CORPORATE_VIDEO, status: StatusProyek.CANCELLED },
  { name: 'Community Event - Ramadhan', category: KategoriProyek.EVENT, status: StatusProyek.COMPLETED },
  { name: 'Series Dokumenter - Kuliner', category: KategoriProyek.FILM_PRODUCTION, status: StatusProyek.CANCELLED },
  { name: 'Wedding Ceremony - Lombok', category: KategoriProyek.WEDDING, status: StatusProyek.COMPLETED },
  { name: 'Investor Day Conference', category: KategoriProyek.EVENT, status: StatusProyek.ACTIVE },
  { name: 'Recruitment Video', category: KategoriProyek.CORPORATE_VIDEO, status: StatusProyek.DRAFT },
  { name: 'Fashion Show Aftermovie', category: KategoriProyek.EVENT, status: StatusProyek.COMPLETED },
  { name: 'Film Indie - Kota', category: KategoriProyek.FILM_PRODUCTION, status: StatusProyek.DRAFT },
  { name: 'Engagement Cinematic', category: KategoriProyek.WEDDING, status: StatusProyek.ON_HOLD },
  { name: 'Exhibition Booth Media', category: KategoriProyek.EVENT, status: StatusProyek.COMPLETED },
  { name: 'Safety Induction Video', category: KategoriProyek.CORPORATE_VIDEO, status: StatusProyek.ACTIVE },
  { name: 'Podcast Production Series', category: KategoriProyek.OTHER, status: StatusProyek.ACTIVE },
  { name: 'Product Review Series', category: KategoriProyek.OTHER, status: StatusProyek.CANCELLED },
  { name: 'Anniversary Company Video', category: KategoriProyek.CORPORATE_VIDEO, status: StatusProyek.COMPLETED },
];

const TASK_TITLES = [
  'Brief dan penjadwalan produksi', 'Riset lokasi & kebutuhan teknis', 'Penyusunan rundown teknis',
  'Persiapan peralatan shooting', 'Rekrutmen & briefing kru', 'Koordinasi dengan klien',
  'Rehearsal & technical check', 'Shooting hari-1', 'Shooting hari-2',
  'Multi-cam setup & test stream', 'Live streaming platform setup', 'Audio & lighting setup',
  'Dokumentasi foto & video', 'Rough cut editing', 'Color grading & finishing',
  'Sound mixing & mastering', 'Motion graphics & title', 'Review internal',
  'Revisi sesuai feedback klien', 'Final delivery & mastering', 'Upload deliverables',
  'Laporan produksi', 'Rekap biaya produksi', 'Penagihan & administrasi',
  'Post-event report', 'Arsip & backup material', 'Evaluasi tim produksi',
  'Social media teaser', 'Distribusi materi ke media', 'Follow-up kepuasan klien',
];

const BANKS = ['BCA Bisnis', 'Mandiri', 'BNI', 'BRI', 'CIMB Niaga'];

const QUO_STATUS_BY_PROJ: Record<StatusProyek, StatusQuotation> = {
  [StatusProyek.DRAFT]: StatusQuotation.DRAFT,
  [StatusProyek.ACTIVE]: StatusQuotation.SENT,
  [StatusProyek.ON_HOLD]: StatusQuotation.REJECTED,
  [StatusProyek.COMPLETED]: StatusQuotation.APPROVED,
  [StatusProyek.CANCELLED]: StatusQuotation.REJECTED,
};

const INV_STATUS_BY_PROJ: Record<StatusProyek, StatusInvoice> = {
  [StatusProyek.DRAFT]: StatusInvoice.DRAFT,
  [StatusProyek.ACTIVE]: StatusInvoice.SENT,
  [StatusProyek.ON_HOLD]: StatusInvoice.OVERDUE,
  [StatusProyek.COMPLETED]: StatusInvoice.PAID,
  [StatusProyek.CANCELLED]: StatusInvoice.REJECTED,
};

const COST_STATUS_BY_PROJ: Record<StatusProyek, StatusBiaya> = {
  [StatusProyek.DRAFT]: StatusBiaya.PENDING,
  [StatusProyek.ACTIVE]: StatusBiaya.PENDING,
  [StatusProyek.ON_HOLD]: StatusBiaya.PENDING,
  [StatusProyek.COMPLETED]: StatusBiaya.APPROVED,
  [StatusProyek.CANCELLED]: StatusBiaya.REJECTED,
};

const PROGRESS_BY_STATUS: Record<StatusProyek, string> = {
  [StatusProyek.DRAFT]: '5.00',
  [StatusProyek.ACTIVE]: '55.00',
  [StatusProyek.ON_HOLD]: '40.00',
  [StatusProyek.COMPLETED]: '100.00',
  [StatusProyek.CANCELLED]: '25.00',
};

async function main() {
  const password = await bcrypt.hash('Password123!', 10);

  // ---- Cleanup (idempotent, urut child → parent) --------------------------
  await prisma.refreshToken.deleteMany();
  await prisma.userSkill.deleteMany();
  await prisma.manpowerSkill.deleteMany();
  await prisma.projectAttachment.deleteMany();
  await prisma.invoiceItem.deleteMany();
  await prisma.quotationItem.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.productionCost.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.quotation.deleteMany();
  await prisma.projectLink.deleteMany();
  await prisma.projectMember.deleteMany();
  await prisma.projectProgress.deleteMany();
  await prisma.task.deleteMany();
  await prisma.project.deleteMany();
  await prisma.client.deleteMany();
  await prisma.companyClient.deleteMany();
  await prisma.manpower.deleteMany();
  await prisma.user.deleteMany();
  await prisma.skill.deleteMany();
  await prisma.productionCostCategory.deleteMany();
  await prisma.position.deleteMany();
  await prisma.invoiceSetting.deleteMany();
  await prisma.companySetting.deleteMany();

  // ---- Master data ---------------------------------------------------------
  const positions = await prisma.position.createManyAndReturn({
    data: POSITIONS.map((name) => ({ name })),
  });
  const skills = await prisma.skill.createManyAndReturn({
    data: SKILLS.map((name) => ({ name })),
  });
  const costCategories = await prisma.productionCostCategory.createManyAndReturn({
    data: COST_CATEGORIES.map((name) => ({ name })),
  });

  const posByName = new Map(positions.map((p) => [p.name, p.id]));

  // ---- Users (30) ----------------------------------------------------------
  const users = await prisma.user.createManyAndReturn({
    data: USER_SEED.map((u, i) => ({
      name: u.name,
      email: u.email,
      passwordHash: password,
      role: u.role,
      positionId: posByName.get(u.pos)!,
      phone: phone(i + 1),
      province: pick(['Jawa Timur', 'DKI Jakarta', 'Jawa Barat', 'Bali', 'DI Yogyakarta'], i),
      city: pick(['Malang', 'Jakarta', 'Bandung', 'Denpasar', 'Yogyakarta'], i),
    })),
  });

  const salesUsers = users.filter((u) => u.role === RoleUser.SALES);
  const pmUsers = users.filter((u) => u.role === RoleUser.PROJECT_MANAGER);
  const prodUsers = users.filter((u) => u.role === RoleUser.PRODUKSI);
  const financeUsers = users.filter((u) => u.role === RoleUser.FINANCE);
  const direktur = users.find((u) => u.role === RoleUser.DIREKTUR)!;

  // ---- User <-> Skill (30) -------------------------------------------------
  await prisma.userSkill.createMany({
    data: users.map((u, i) => ({ userId: u.id, skillId: skills[(i * 5) % skills.length].id })),
  });

  // ---- Company clients (30) + Clients PIC (30) -----------------------------
  const companies = await prisma.companyClient.createManyAndReturn({
    data: COMPANIES.map((name, i) => ({
      name,
      email: `corp${num(i, 2)}@${name.toLowerCase().replace(/[^a-z0-9]/g, '')}.co.id`,
      phone: officePhone(i),
      website: `https://www.${name.toLowerCase().replace(/[^a-z0-9]/g, '')}.co.id`,
      address: `${pick(['Jakarta', 'Surabaya', 'Bandung', 'Medan', 'Makassar'], i)}, Indonesia`,
      province: pick(['DKI Jakarta', 'Jawa Timur', 'Jawa Barat', 'Sumatera Utara', 'Sulawesi Selatan'], i),
      city: pick(['Jakarta', 'Surabaya', 'Bandung', 'Medan', 'Makassar'], i),
    })),
  });

  const clients = await prisma.client.createManyAndReturn({
    data: companies.map((c, i) => ({
      companyClientId: c.id,
      name: PIC_NAMES[i],
      email: `${PIC_NAMES[i].split(' ')[0].toLowerCase()}.${num(i, 2)}@client.mail.com`,
      phone: phone(i + 100),
      province: pick(['Jawa Timur', 'DKI Jakarta', 'Jawa Barat', 'Bali'], i),
      city: pick(['Malang', 'Jakarta', 'Bandung', 'Denpasar'], i),
    })),
  });

  // ---- Manpower (30) -------------------------------------------------------
  const manpower = await prisma.manpower.createManyAndReturn({
    data: MANPOWER.map((name, i) => {
      const pos = positions[(i * 7 + 2) % positions.length];
      return {
        name,
        position: pos.name,
        positionId: pos.id,
        role: pick([RoleUser.PRODUKSI, RoleUser.PRODUKSI, RoleUser.SALES, RoleUser.FINANCE, RoleUser.PROJECT_MANAGER], i),
        type: i % 5 === 0 ? ManpowerType.VENDOR : ManpowerType.INDIVIDUAL,
        email: `${name.split(' ')[0].toLowerCase()}.${num(i, 2)}@crew.makromedia.id`,
        phone: phone(i + 200),
        skill: SKILLS[(i * 3) % SKILLS.length],
        employmentStatus: pick(EMPLOYMENT_STATUSES, i),
        gender: i % 2 === 0 ? Gender.MALE : Gender.FEMALE,
        standardRate: String(100000 + (i % 10) * 50000),
        province: pick(['Jawa Timur', 'DKI Jakarta', 'Jawa Barat', 'Bali', 'DI Yogyakarta'], i),
        city: pick(['Malang', 'Jakarta', 'Bandung', 'Denpasar', 'Yogyakarta'], i),
        bankName: pick(BANKS, i),
        bankAccountNo: String(726500000 + i * 10013),
        accountHolder: name,
      };
    }),
  });

  // ---- Manpower <-> Skill (30) ----------------------------------------------
  await prisma.manpowerSkill.createMany({
    data: manpower.map((m, i) => ({ manpowerId: m.id, skillId: skills[(i * 7) % skills.length].id })),
  });

  // ---- Projects (30) --------------------------------------------------------
  const projects = await prisma.project.createManyAndReturn({
    data: PROJECTS.map((p, i) => {
      const value = 5000000 * ((i % 7) + 1);
      const year = 2024 + (i % 3);
      const month = i % 12;
      return {
        name: p.name,
        description: `Produksi ${p.category.replace(/_/g, ' ').toLowerCase()} untuk ${COMPANIES[i]}.`,
        category: p.category,
        status: p.status,
        clientId: clients[i % clients.length].id,
        createdById: salesUsers[i % salesUsers.length].id,
        projectManagerId: p.status === StatusProyek.DRAFT ? null : pmUsers[i % pmUsers.length].id,
        clientType: pick(['Corporate', 'Event Organizer', 'Perorangan', 'Instansi'], i),
        partnershipModel: i % 2 === 0 ? 'B2B' : 'B2C',
        venue: p.category === KategoriProyek.EVENT ? pick(['Balai Kota Malang', 'Grand Ballroom', 'Convention Center', 'Outdoor Venue'], i) : null,
        contractValue: String(value),
        eventDate: p.category === KategoriProyek.EVENT ? new Date(year, month, 20) : null,
        startDate: new Date(year, month, 1),
        endDate: new Date(year, month, 28),
      };
    }),
  });

  // ---- Project members (30) -------------------------------------------------
  await prisma.projectMember.createMany({
    data: projects.map((p, i) => ({
      projectId: p.id,
      userId: pick([...prodUsers, ...pmUsers], i).id,
    })),
  });

  // ---- Project links (30) ----------------------------------------------------
  await prisma.projectLink.createMany({
    data: projects.map((p, i) => ({
      projectId: p.id,
      label: i % 2 === 0 ? 'Deliverables' : 'Google Drive',
      url: `https://drive.google.com/drive/folders/mis-${num(i, 2)}`,
      type: i % 2 === 0 ? ProjectLinkType.DELIVERABLE : ProjectLinkType.ADDITIONAL,
    })),
  });

  // ---- Project attachments (30) ----------------------------------------------
  await prisma.projectAttachment.createMany({
    data: projects.map((p, i) => ({
      projectId: p.id,
      fileName: `brief-proyek-${num(i, 2)}.pdf`,
      mimeType: 'application/pdf',
      size: 4096 + i * 128,
      data: Buffer.from(`Synthetic attachment stub #${i + 1} for ${p.name}`),
      uploadedById: salesUsers[i % salesUsers.length].id,
    })),
  });

  // ---- Tasks (30) ------------------------------------------------------------
  await prisma.task.createMany({
    data: TASK_TITLES.map((title, i) => {
      const progress = [0, 25, 50, 75, 100][i % 5];
      const status = progress === 100 ? StatusTask.DONE : progress > 0 ? StatusTask.IN_PROGRESS : StatusTask.TODO;
      return {
        projectId: projects[i % projects.length].id,
        assignedToId: prodUsers[i % prodUsers.length].id,
        title,
        description: `Langkah produksi: ${title.toLowerCase()}.`,
        startDate: new Date(2025 + (i % 2), (i % 12), 1),
        dueDate: new Date(2025 + (i % 2), (i % 12), 15),
        progress,
        status,
        notes: status === StatusTask.DONE ? 'Selesai tepat waktu.' : null,
      };
    }),
  });

  // ---- Project progress (30) --------------------------------------------------
  await prisma.projectProgress.createMany({
    data: projects.map((p, i) => ({
      projectId: p.id,
      createdById: pmUsers[i % pmUsers.length].id,
      percentage: PROGRESS_BY_STATUS[p.status],
      notes: `Update progress ${p.name}.`,
    })),
  });

  // ---- Quotations (30) + items (30) -------------------------------------------
  const quotations = await prisma.quotation.createManyAndReturn({
    data: projects.map((p, i) => {
      const value = 5000000 * ((i % 7) + 1);
      return {
        projectId: p.id,
        createdById: salesUsers[i % salesUsers.length].id,
        quotationNumber: `${num(i, 3)}/QUO.MAKROMEDIA/${num((i % 12), 2)}/${2024 + (i % 3)}`,
        subtotal: String(value),
        totalValue: String(value),
        status: QUO_STATUS_BY_PROJ[p.status],
        notes: p.status === StatusProyek.CANCELLED ? 'Ditutup tanpa realisasi.' : null,
      };
    }),
  });

  await prisma.quotationItem.createMany({
    data: quotations.map((q, i) => {
      const value = 5000000 * ((i % 7) + 1);
      return {
        quotationId: q.id,
        item: `Paket Produksi - ${PROJECTS[i].name}`,
        description: `Jasa produksi ${PROJECTS[i].category.replace(/_/g, ' ').toLowerCase()}.`,
        unitPrice: String(value),
        quantity: 1,
        frequency: 1,
        period: 'paket',
        subTotal: String(value),
      };
    }),
  });

  // ---- Invoices (30) + items (30) ----------------------------------------------
  const invoices = await prisma.invoice.createManyAndReturn({
    data: projects.map((p, i) => {
      const value = 5000000 * ((i % 7) + 1);
      return {
        projectId: p.id,
        createdById: financeUsers[i % financeUsers.length].id,
        invoiceNumber: `${num(i, 3)}/INV.MAKROMEDIA/${num((i % 12), 2)}/${2024 + (i % 3)}`,
        subtotal: String(value),
        amount: String(value),
        status: INV_STATUS_BY_PROJ[p.status],
        dueDate: new Date(2024 + (i % 3), (i % 12), 28),
        paymentTermLabel: i % 2 === 0 ? 'Termin 1 / DP 50%' : 'Pelunasan',
        termsOfCondition: [],
        notes: 'Pembayaran melalui transfer bank.',
      };
    }),
  });

  await prisma.invoiceItem.createMany({
    data: invoices.map((inv, i) => {
      const value = 5000000 * ((i % 7) + 1);
      return {
        invoiceId: inv.id,
        item: `Tagihan - ${PROJECTS[i].name}`,
        description: 'Paket produksi & jasa kreatif.',
        unitPrice: String(value),
        quantity: 1,
        frequency: 1,
        period: 'paket',
        subTotal: String(value),
      };
    }),
  });

  // ---- Production costs (30) ----------------------------------------------------
  await prisma.productionCost.createMany({
    data: projects.map((p, i) => {
      const unitPrice = 300000 * ((i % 6) + 1);
      const quantity = 1;
      const frequency = (i % 3) + 1;
      const amount = unitPrice * quantity * frequency;
      const status = COST_STATUS_BY_PROJ[p.status];
      return {
        projectId: p.id,
        createdById: pmUsers[i % pmUsers.length].id,
        category: costCategories[i % costCategories.length].name,
        description: `Kebutuhan ${costCategories[i % costCategories.length].name.toLowerCase()}.`,
        executorName: pick(MANPOWER, i),
        unitPrice: String(unitPrice),
        quantity,
        frequency,
        amount: String(amount),
        status,
        submittedAt: new Date(2024 + (i % 3), (i % 12), 5),
        approvedById: status === StatusBiaya.APPROVED ? direktur.id : null,
        approvedAt: status === StatusBiaya.APPROVED ? new Date(2024 + (i % 3), (i % 12), 7) : null,
        rejectionNote: status === StatusBiaya.REJECTED ? 'Melebihi anggaran yang disetujui.' : null,
      };
    }),
  });

  // ---- Payments (30) ---------------------------------------------------------------
  await prisma.payment.createMany({
    data: projects.map((p, i) => {
      const value = 5000000 * ((i % 7) + 1);
      return {
        projectId: p.id,
        amount: String(i % 2 === 0 ? value : Math.round(value / 2)),
        paymentMethod: pick(['Transfer', 'Cek', 'QRIS', 'Kartu Kredit'], i),
        bankTo: pick(BANKS, i),
        bankAccount: String(726500000 + i * 10013),
        note: i % 2 === 0 ? 'Pembayaran DP' : 'Pelunasan',
        paidAt: new Date(2024 + (i % 3), (i % 12), 10),
      };
    }),
  });

  // ---- Refresh tokens (30) -----------------------------------------------------------
  await prisma.refreshToken.createMany({
    data: users.map((u, i) => ({
      userId: u.id,
      tokenHash: fakeHash(i),
      expiresAt: new Date(Date.now() + (30 + i) * 86400000),
    })),
  });

  // ---- Singleton settings --------------------------------------------------------------
  await prisma.invoiceSetting.create({
    data: {
      pphPercent: 2,
      termsOfCondition: [
        'Pembayaran dilakukan sesuai termin yang tercantum dalam invoice.',
        'Harga sudah termasuk PPN 11% dan dipotong PPh sesuai ketentuan.',
      ],
      paymentInstruction: 'Transfer ke rekening perusahaan yang tertera.',
      bankAccounts: [{ bank: 'BCA', accountNumber: '7265189474', holder: 'CV Makromedia Visual' }],
      signerName: 'Direktur Utama',
      signerPosition: 'Direktur',
      signerUserId: direktur.id,
    },
  });

  await prisma.companySetting.create({
    data: {
      name: 'CV. Makromedia Visual',
      email: 'info@makromedia.id',
      phone: '0341-555000',
      website: 'https://makromedia.id',
      address: 'Jl. Kreatif No. 1, Malang, Jawa Timur',
      npwp: '01.234.567.8-901.000',
      bankAccounts: [{ bank: 'BCA', accountNumber: '7265189474', holder: 'CV Makromedia Visual' }],
    },
  });

  console.log('✅ Seed selesai. Jumlah data sintetis per tabel:');
  console.log(`   positions: ${positions.length}, skills: ${skills.length}, categories: ${costCategories.length}`);
  console.log(`   users: ${users.length}, manpower: ${manpower.length}, companies: ${companies.length}, clients: ${clients.length}`);
  console.log(`   projects: ${projects.length}, quotations: ${quotations.length}, invoices: ${invoices.length}`);
  console.log('   (tasks/progress/items/costs/payments/members/links/attachments/refresh-tokens: 30 masing-masing)');
  console.log('Login demo - password semua akun: Password123!');
  console.log('   direktur@makromedia.id | finance@makromedia.id | sales@makromedia.id | pm@makromedia.id | produksi@makromedia.id');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
