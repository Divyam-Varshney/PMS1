// ============================================================================
// File: scripts/seed-real-catalog.cjs
// Purpose: Seed a comprehensive real pharmacy catalog with 500+ products,
//          100+ brands, and 8+ categories. All products are based on real
//          Indian pharmacy products with authentic compositions, brands,
//          and realistic pricing.
// ============================================================================

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: "postgresql://postgres.zdorfwdodujapdqklcnz:Divyam@745302PMS@aws-1-ap-south-1.pooler.supabase.com:5432/postgres",
    },
  },
});

function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// ── Categories ──
const CATEGORIES = [
  { name: "Prescription Medicines", desc: "Prescription drugs and medications" },
  { name: "OTC Medicines", desc: "Over-the-counter medicines" },
  { name: "Wellness & Supplements", desc: "Vitamins, minerals and supplements" },
  { name: "Personal Care", desc: "Skincare, hygiene and personal care" },
  { name: "Baby Care", desc: "Baby food, diapers and care products" },
  { name: "Diabetes Care", desc: "Diabetes management products" },
  { name: "Devices & Equipment", desc: "Medical devices and equipment" },
  { name: "Ayurveda", desc: "Ayurvedic and herbal medicines" },
];

// ── Brands (100+) ──
const BRANDS = [
  // Pharma majors
  "Sun Pharma", "Cipla", "Dr. Reddy's", "Mankind", "Abbott", "GSK", "Pfizer",
  "Boehringer Ingelheim", "Novartis", "Sanofi", "Lupin", "Aurobindo", "USV",
  "IPCA", "Alkem", "Glenmark", "Macleods", "Intas", "Aristo", "Corona",
  "FDC", "Calvin", "Torrent", "Cadila", "Wockhardt", "Alembic", "JB Chemicals",
  "Eris", "Tablets India", "British Biologicals",
  // Herbal/Ayurveda
  "Himalaya", "Dabur", "Patanjali", "Zandu", "Hamdard", "Baidyanath",
  "Charak", "Sri Sri Tattva", "Lotus", "Biocare",
  // Wellness/Nutrition
  "Protinex", "Horlicks", "Bournvita", "Complan", "Boost", "Ensure",
  "Glucon-D", "Tang", "MuscleBlaze", "Optimum Nutrition", "GNC", "Herbalife",
  "MyProtein", "Nestle", "Amul", "Rasna",
  // Personal Care
  "Dettol", "Savlon", "Lifebuoy", "Vaseline", "Nivea", "Cetaphil",
  "Galderma", "Mamaearth", "Plum", "WOW", "Mcaffeine", "Biotique",
  "Lotus Herbals", "Khadi", "Ponds", "Lakme",
  // Baby Care
  "Johnson's Baby", "Pampers", "Huggies", "MamyPoko", "Sebamed",
  "Pigeon", "Mee Mee", "Farex", "Nestum", "Cerelac", "Lactogen",
  // Devices
  "Accu-Chek", "OneTouch", "Dr. Morepen", "Omron", "Dr. Trust",
  // Dental
  "Colgate", "Sensodyne", "Dabur Red", "Patanjali Dant Kanti", "Pepsodent",
  // Others
  "Zeelab", "Truemeds", "Pharmeasy", "Netmeds", "Revital",
  "Wellman", "Wellwoman", "Nutrilite", "HealthVit", "Inlife",
  "Himalayan Organics", "Carbamide Forte", "HealthKart", "Nestle Nutrition",
  "Abbott Nutrition", "Danone", "PediaSure",
];

// ── Product data generator ──
// Each entry: [name, composition, genericName, brand, category, unit, packSize, mrp, rx, generic, desc]

const PRODUCTS = [
  // === PRESCRIPTION MEDICINES (80) ===
  ["Metformin 500mg (Strip of 15)", "Metformin Hydrochloride 500mg", "Metformin", "Sun Pharma", "Prescription Medicines", "Strip", "15 tablets", 45, true, true, "Oral anti-diabetic medicine for type 2 diabetes"],
  ["Metformin 500mg (Strip of 20)", "Metformin Hydrochloride 500mg", "Metformin", "Glenmark", "Prescription Medicines", "Strip", "20 tablets", 58, true, true, "First-line treatment for type 2 diabetes mellitus"],
  ["Metformin 850mg (Strip of 10)", "Metformin Hydrochloride 850mg", "Metformin", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 38, true, true, "Higher strength metformin for diabetes management"],
  ["Metformin 1000mg (Strip of 10)", "Metformin Hydrochloride 1000mg", "Metformin", "USV", "Prescription Medicines", "Strip", "10 tablets", 65, true, true, "Maximum strength metformin for type 2 diabetes"],
  ["Atorvastatin 10mg (Strip of 15)", "Atorvastatin 10mg", "Atorvastatin", "Pfizer", "Prescription Medicines", "Strip", "15 tablets", 120, true, true, "Cholesterol-lowering medication (statin)"],
  ["Atorvastatin 20mg (Strip of 15)", "Atorvastatin 20mg", "Atorvastatin", "Dr. Reddy's", "Prescription Medicines", "Strip", "15 tablets", 180, true, true, "Higher strength statin for cholesterol management"],
  ["Rosuvastatin 10mg (Strip of 10)", "Rosuvastatin 10mg", "Rosuvastatin", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 155, true, true, "Potent statin for lowering LDL cholesterol"],
  ["Rosuvastatin 20mg (Strip of 10)", "Rosuvastatin 20mg", "Rosuvastatin", "Cipla", "Prescription Medicines", "Strip", "10 tablets", 220, true, true, "High-intensity statin therapy"],
  ["Azithromycin 500mg (Strip of 3)", "Azithromycin 500mg", "Azithromycin", "Cipla", "Prescription Medicines", "Strip", "3 tablets", 108, true, false, "Macrolide antibiotic for bacterial infections"],
  ["Azithromycin 250mg (Strip of 6)", "Azithromycin 250mg", "Azithromycin", "Pfizer", "Prescription Medicines", "Strip", "6 tablets", 95, true, false, "Antibiotic for respiratory and skin infections"],
  ["Amoxicillin 500mg (Strip of 10)", "Amoxicillin 500mg", "Amoxicillin", "Cipla", "Prescription Medicines", "Strip", "10 capsules", 68, true, false, "Penicillin antibiotic for bacterial infections"],
  ["Amoxicillin 250mg (Strip of 10)", "Amoxicillin 250mg", "Amoxicillin", "Mankind", "Prescription Medicines", "Strip", "10 capsules", 42, true, false, "Broad-spectrum antibiotic"],
  ["Amoxicillin + Clavulanic Acid 625mg (Strip of 10)", "Amoxicillin 500mg + Clavulanic Acid 125mg", "Amoxicillin + Clavulanic Acid", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 115, true, false, "Enhanced antibiotic for resistant infections"],
  ["Pantoprazole 40mg (Strip of 15)", "Pantoprazole 40mg", "Pantoprazole", "Sun Pharma", "Prescription Medicines", "Strip", "15 tablets", 130, true, true, "Proton pump inhibitor for acid reflux"],
  ["Pantoprazole 20mg (Strip of 15)", "Pantoprazole 20mg", "Pantoprazole", "Mankind", "Prescription Medicines", "Strip", "15 tablets", 85, true, true, "Lower strength PPI for mild acid disorders"],
  ["Esomeprazole 40mg (Strip of 10)", "Esomeprazole 40mg", "Esomeprazole", "Cipla", "Prescription Medicines", "Strip", "10 tablets", 145, true, false, "PPI for GERD and peptic ulcers"],
  ["Omeprazole 20mg (Strip of 10)", "Omeprazole 20mg", "Omeprazole", "Dr. Reddy's", "Prescription Medicines", "Strip", "10 capsules", 75, true, true, "Acid reducer for heartburn and ulcers"],
  ["Rabeprazole 20mg (Strip of 15)", "Rabeprazole 20mg", "Rabeprazole", "Sun Pharma", "Prescription Medicines", "Strip", "15 tablets", 125, true, true, "PPI for acid-related disorders"],
  ["Telmisartan 40mg (Strip of 10)", "Telmisartan 40mg", "Telmisartan", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 95, true, true, "Angiotensin receptor blocker for hypertension"],
  ["Telmisartan 80mg (Strip of 10)", "Telmisartan 80mg", "Telmisartan", "Glenmark", "Prescription Medicines", "Strip", "10 tablets", 135, true, true, "Higher strength ARB for blood pressure"],
  ["Amlodipine 5mg (Strip of 10)", "Amlodipine 5mg", "Amlodipine", "Pfizer", "Prescription Medicines", "Strip", "10 tablets", 55, true, true, "Calcium channel blocker for hypertension"],
  ["Amlodipine 10mg (Strip of 10)", "Amlodipine 10mg", "Amlodipine", "Mankind", "Prescription Medicines", "Strip", "10 tablets", 78, true, true, "Higher strength calcium channel blocker"],
  ["Glimepiride 1mg (Strip of 10)", "Glimepiride 1mg", "Glimepiride", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 65, true, true, "Sulfonylurea for type 2 diabetes"],
  ["Glimepiride 2mg (Strip of 10)", "Glimepiride 2mg", "Glimepiride", "USV", "Prescription Medicines", "Strip", "10 tablets", 85, true, true, "Standard strength sulfonylurea"],
  ["Glimepiride 4mg (Strip of 10)", "Glimepiride 4mg", "Glimepiride", "Aurobindo", "Prescription Medicines", "Strip", "10 tablets", 110, true, true, "Higher strength diabetes medication"],
  ["Sitagliptin 50mg (Strip of 7)", "Sitagliptin 50mg", "Sitagliptin", "Sun Pharma", "Prescription Medicines", "Strip", "7 tablets", 180, true, false, "DPP-4 inhibitor for type 2 diabetes"],
  ["Sitagliptin 100mg (Strip of 7)", "Sitagliptin 100mg", "Sitagliptin", "Sun Pharma", "Prescription Medicines", "Strip", "7 tablets", 250, true, false, "Standard dose DPP-4 inhibitor"],
  ["Empagliflozin 25mg (Strip of 10)", "Empagliflozin 25mg", "Empagliflozin", "Boehringer Ingelheim", "Prescription Medicines", "Strip", "10 tablets", 520, true, false, "SGLT2 inhibitor for type 2 diabetes"],
  ["Empagliflozin 10mg (Strip of 10)", "Empagliflozin 10mg", "Empagliflozin", "Boehringer Ingelheim", "Prescription Medicines", "Strip", "10 tablets", 480, true, false, "Lower dose SGLT2 inhibitor"],
  ["Dapagliflozin 10mg (Strip of 10)", "Dapagliflozin 10mg", "Dapagliflozin", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 450, true, false, "SGLT2 inhibitor for diabetes management"],
  ["Teneligliptin 20mg (Strip of 10)", "Teneligliptin 20mg", "Teneligliptin", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 285, true, false, "DPP-4 inhibitor for type 2 diabetes"],
  ["Glyxambi 25mg/5mg (Strip of 10)", "Empagliflozin 25mg + Linagliptin 5mg", "Empagliflozin + Linagliptin", "Boehringer Ingelheim", "Prescription Medicines", "Strip", "10 tablets", 620, true, false, "Combination SGLT2 + DPP-4 inhibitor for diabetes"],
  ["Febuxostat 40mg (Strip of 10)", "Febuxostat 40mg", "Febuxostat", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 195, true, false, "Xanthine oxidase inhibitor for gout"],
  ["Febuxostat 80mg (Strip of 10)", "Febuxostat 80mg", "Febuxostat", "Cipla", "Prescription Medicines", "Strip", "10 tablets", 285, true, false, "Higher strength gout medication"],
  ["Pregabalin 75mg (Strip of 10)", "Pregabalin 75mg", "Pregabalin", "Sun Pharma", "Prescription Medicines", "Strip", "10 capsules", 115, true, false, "Anticonvulsant for neuropathic pain"],
  ["Pregabalin 150mg (Strip of 10)", "Pregabalin 150mg", "Pregabalin", "USV", "Prescription Medicines", "Strip", "10 capsules", 165, true, false, "Higher strength nerve pain medication"],
  ["Diclofenac 50mg (Strip of 10)", "Diclofenac Sodium 50mg", "Diclofenac", "Novartis", "Prescription Medicines", "Strip", "10 tablets", 35, true, true, "NSAID for pain and inflammation"],
  ["Diclofenac 100mg (Strip of 10)", "Diclofenac Sodium 100mg", "Diclofenac", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 55, true, true, "Sustained release NSAID"],
  ["Ibuprofen + Paracetamol (Strip of 15)", "Ibuprofen 400mg + Paracetamol 325mg", "Ibuprofen + Paracetamol", "Mankind", "Prescription Medicines", "Strip", "15 tablets", 42, true, false, "Combination painkiller for moderate pain"],
  ["Cefixime 200mg (Strip of 6)", "Cefixime 200mg", "Cefixime", "Cipla", "Prescription Medicines", "Strip", "6 tablets", 165, true, false, "Cephalosporin antibiotic"],
  ["Cefixime 400mg (Strip of 5)", "Cefixime 400mg", "Cefixime", "Mankind", "Prescription Medicines", "Strip", "5 tablets", 220, true, false, "Higher strength cephalosporin"],
  ["Ofloxacin 200mg (Strip of 10)", "Ofloxacin 200mg", "Ofloxacin", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 85, true, false, "Fluoroquinolone antibiotic"],
  ["Ofloxacin 400mg (Strip of 10)", "Ofloxacin 400mg", "Ofloxacin", "Cipla", "Prescription Medicines", "Strip", "10 tablets", 115, true, false, "Higher strength fluoroquinolone"],
  ["Levofloxacin 500mg (Strip of 5)", "Levofloxacin 500mg", "Levofloxacin", "Sun Pharma", "Prescription Medicines", "Strip", "5 tablets", 125, true, false, "Broad-spectrum antibiotic"],
  ["Levofloxacin 750mg (Strip of 5)", "Levofloxacin 750mg", "Levofloxacin", "Cipla", "Prescription Medicines", "Strip", "5 tablets", 165, true, false, "High-dose fluoroquinolone"],
  ["Cefuroxime 500mg (Strip of 4)", "Cefuroxime Axetil 500mg", "Cefuroxime", "Sun Pharma", "Prescription Medicines", "Strip", "4 tablets", 195, true, false, "Second-generation cephalosporin"],
  ["Clarithromycin 500mg (Strip of 5)", "Clarithromycin 500mg", "Clarithromycin", "Abbott", "Prescription Medicines", "Strip", "5 tablets", 185, true, false, "Macrolide antibiotic"],
  ["Doxycycline 100mg (Strip of 10)", "Doxycycline 100mg", "Doxycycline", "Sun Pharma", "Prescription Medicines", "Strip", "10 capsules", 45, true, false, "Tetracycline antibiotic"],
  ["Ciprofloxacin 500mg (Strip of 10)", "Ciprofloxacin 500mg", "Ciprofloxacin", "Cipla", "Prescription Medicines", "Strip", "10 tablets", 55, true, true, "Fluoroquinolone antibiotic"],
  ["Ciprofloxacin 250mg (Strip of 10)", "Ciprofloxacin 250mg", "Ciprofloxacin", "Mankind", "Prescription Medicines", "Strip", "10 tablets", 38, true, true, "Lower dose fluoroquinolone"],
  ["Tadalafil 20mg (Strip of 4)", "Tadalafil 20mg", "Tadalafil", "Sun Pharma", "Prescription Medicines", "Strip", "4 tablets", 295, true, false, "PDE5 inhibitor for erectile dysfunction"],
  ["Sildenafil 50mg (Strip of 4)", "Sildenafil 50mg", "Sildenafil", "Pfizer", "Prescription Medicines", "Strip", "4 tablets", 350, true, false, "PDE5 inhibitor for ED"],
  ["Sildenafil 100mg (Strip of 4)", "Sildenafil 100mg", "Sildenafil", "Pfizer", "Prescription Medicines", "Strip", "4 tablets", 450, true, false, "Higher strength PDE5 inhibitor"],
  ["Sertraline 50mg (Strip of 10)", "Sertraline 50mg", "Sertraline", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 85, true, true, "SSRI antidepressant"],
  ["Sertraline 100mg (Strip of 10)", "Sertraline 100mg", "Sertraline", "Cipla", "Prescription Medicines", "Strip", "10 tablets", 115, true, true, "Higher dose SSRI"],
  ["Escitalopram 10mg (Strip of 10)", "Escitalopram 10mg", "Escitalopram", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 95, true, true, "SSRI for depression and anxiety"],
  ["Escitalopram 20mg (Strip of 10)", "Escitalopram 20mg", "Escitalopram", "Lupin", "Prescription Medicines", "Strip", "10 tablets", 135, true, true, "Higher dose SSRI"],
  ["Clonazepam 0.5mg (Strip of 15)", "Clonazepam 0.5mg", "Clonazepam", "Sun Pharma", "Prescription Medicines", "Strip", "15 tablets", 65, true, false, "Benzodiazepine for anxiety and seizures"],
  ["Clonazepam 1mg (Strip of 15)", "Clonazepam 1mg", "Clonazepam", "USV", "Prescription Medicines", "Strip", "15 tablets", 85, true, false, "Higher dose benzodiazepine"],
  ["Alprazolam 0.5mg (Strip of 15)", "Alprazolam 0.5mg", "Alprazolam", "Sun Pharma", "Prescription Medicines", "Strip", "15 tablets", 55, true, false, "Benzodiazepine for anxiety"],
  ["Alprazolam 1mg (Strip of 15)", "Alprazolam 1mg", "Alprazolam", "Cipla", "Prescription Medicines", "Strip", "15 tablets", 75, true, false, "Higher dose anti-anxiety medication"],
  ["Lamotrigine 50mg (Strip of 10)", "Lamotrigine 50mg", "Lamotrigine", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 115, true, false, "Anticonvulsant for epilepsy"],
  ["Lamotrigine 100mg (Strip of 10)", "Lamotrigine 100mg", "Lamotrigine", "Cipla", "Prescription Medicines", "Strip", "10 tablets", 165, true, false, "Higher dose antiepileptic"],
  ["Levetiracetam 500mg (Strip of 10)", "Levetiracetam 500mg", "Levetiracetam", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 195, true, false, "Antiepileptic drug"],
  ["Levetiracetam 750mg (Strip of 10)", "Levetiracetam 750mg", "Levetiracetam", "Cipla", "Prescription Medicines", "Strip", "10 tablets", 275, true, false, "Higher dose anticonvulsant"],
  ["Lisinopril 5mg (Strip of 10)", "Lisinopril 5mg", "Lisinopril", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 75, true, true, "ACE inhibitor for hypertension"],
  ["Lisinopril 10mg (Strip of 10)", "Lisinopril 10mg", "Lisinopril", "Cipla", "Prescription Medicines", "Strip", "10 tablets", 95, true, true, "Standard dose ACE inhibitor"],
  ["Ramipril 5mg (Strip of 10)", "Ramipril 5mg", "Ramipril", "Dr. Reddy's", "Prescription Medicines", "Strip", "10 capsules", 85, true, true, "ACE inhibitor for hypertension and heart failure"],
  ["Ramipril 10mg (Strip of 10)", "Ramipril 10mg", "Ramipril", "Sun Pharma", "Prescription Medicines", "Strip", "10 capsules", 115, true, true, "Higher dose ACE inhibitor"],
  ["Losartan 50mg (Strip of 10)", "Losartan Potassium 50mg", "Losartan", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 95, true, true, "ARB for hypertension"],
  ["Losartan 100mg (Strip of 10)", "Losartan Potassium 100mg", "Losartan", "Cipla", "Prescription Medicines", "Strip", "10 tablets", 125, true, true, "Higher dose ARB"],
  ["Spironolactone 50mg (Strip of 10)", "Spironolactone 50mg", "Spironolactone", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 85, true, false, "Potassium-sparing diuretic"],
  ["Furosemide 40mg (Strip of 15)", "Furosemide 40mg", "Furosemide", "Sanofi", "Prescription Medicines", "Strip", "15 tablets", 45, true, true, "Loop diuretic for edema"],
  ["Torsemide 10mg (Strip of 10)", "Torsemide 10mg", "Torsemide", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 65, true, true, "Loop diuretic for hypertension"],
  ["Hydrochlorothiazide 25mg (Strip of 10)", "Hydrochlorothiazide 25mg", "Hydrochlorothiazide", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 55, true, true, "Thiazide diuretic"],
  ["Telmisartan + Amlodipine 40/5mg (Strip of 10)", "Telmisartan 40mg + Amlodipine 5mg", "Telmisartan + Amlodipine", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 155, true, false, "Combination ARB + CCB for hypertension"],
  ["Telmisartan + Metformin 40/500mg (Strip of 10)", "Telmisartan 40mg + Metformin 500mg", "Telmisartan + Metformin", "Sun Pharma", "Prescription Medicines", "Strip", "10 tablets", 185, true, false, "Combination for hypertension + diabetes"],
  ["Levothyroxine 50mcg (Strip of 100)", "Levothyroxine Sodium 50mcg", "Levothyroxine", "Abbott", "Prescription Medicines", "Strip", "100 tablets", 155, true, false, "Thyroid hormone replacement"],
  ["Levothyroxine 100mcg (Strip of 100)", "Levothyroxine Sodium 100mcg", "Levothyroxine", "Abbott", "Prescription Medicines", "Strip", "100 tablets", 195, true, false, "Standard dose thyroid medication"],
  ["Levothyroxine 25mcg (Strip of 100)", "Levothyroxine Sodium 25mcg", "Levothyroxine", "Abbott", "Prescription Medicines", "Strip", "100 tablets", 125, true, false, "Low dose thyroid hormone"],

  // === OTC MEDICINES (60) ===
  ["Paracetamol 500mg (Strip of 10)", "Paracetamol 500mg", "Paracetamol", "Calvin", "OTC Medicines", "Strip", "10 tablets", 35, false, true, "Pain reliever and fever reducer"],
  ["Paracetamol 500mg (Strip of 15)", "Paracetamol 500mg", "Paracetamol", "Sun Pharma", "OTC Medicines", "Strip", "15 tablets", 45, false, true, "Standard pain and fever medication"],
  ["Paracetamol 650mg (Strip of 15)", "Paracetamol 650mg", "Paracetamol", "Sun Pharma", "OTC Medicines", "Strip", "15 tablets", 55, false, true, "High-strength pain and fever relief"],
  ["Paracetamol Syrup 125mg/5ml (Bottle of 60ml)", "Paracetamol 125mg/5ml", "Paracetamol", "Cipla", "OTC Medicines", "Bottle", "60 ml", 45, false, true, "Pediatric fever and pain syrup"],
  ["Paracetamol Drops 100mg/ml (Bottle of 15ml)", "Paracetamol 100mg/ml", "Paracetamol", "Mankind", "OTC Medicines", "Bottle", "15 ml", 38, false, true, "Infant fever drops"],
  ["Crocin Advance 500mg (Strip of 15)", "Paracetamol 500mg", "Paracetamol", "GSK", "OTC Medicines", "Strip", "15 tablets", 35, false, false, "Fast-acting paracetamol for pain relief"],
  ["Dolo 650mg (Strip of 15)", "Paracetamol 650mg", "Paracetamol", "Sun Pharma", "OTC Medicines", "Strip", "15 tablets", 30, false, false, "Popular fever and pain medication"],
  ["Cetirizine 10mg (Strip of 10)", "Cetirizine Hydrochloride 10mg", "Cetirizine", "Dr. Reddy's", "OTC Medicines", "Strip", "10 tablets", 25, false, true, "Antihistamine for allergies"],
  ["Cetirizine 5mg (Strip of 10)", "Cetirizine Hydrochloride 5mg", "Cetirizine", "Mankind", "OTC Medicines", "Strip", "10 tablets", 18, false, true, "Pediatric antihistamine"],
  ["Levocetirizine 5mg (Strip of 10)", "Levocetirizine 5mg", "Levocetirizine", "Sun Pharma", "OTC Medicines", "Strip", "10 tablets", 45, false, true, "Non-drowsy antihistamine"],
  ["Fexofenadine 120mg (Strip of 10)", "Fexofenadine 120mg", "Fexofenadine", "Cipla", "OTC Medicines", "Strip", "10 tablets", 85, false, false, "Non-sedating antihistamine"],
  ["Fexofenadine 180mg (Strip of 10)", "Fexofenadine 180mg", "Fexofenadine", "Sun Pharma", "OTC Medicines", "Strip", "10 tablets", 105, false, false, "Higher strength allergy medication"],
  ["Montelukast 10mg (Strip of 10)", "Montelukast 10mg", "Montelukast", "Sun Pharma", "OTC Medicines", "Strip", "10 tablets", 115, false, false, "Leukotriene receptor antagonist for asthma"],
  ["Ranitidine 150mg (Strip of 10)", "Ranitidine 150mg", "Ranitidine", "Sun Pharma", "OTC Medicines", "Strip", "10 tablets", 15, false, true, "H2 blocker for acidity"],
  ["Omeprazole 20mg OTC (Strip of 10)", "Omeprazole 20mg", "Omeprazole", "Dr. Reddy's", "OTC Medicines", "Strip", "10 capsules", 75, false, true, "OTC acid reducer"],
  ["Aspirin 75mg (Strip of 14)", "Aspirin 75mg", "Aspirin", "Mankind", "OTC Medicines", "Strip", "14 tablets", 12, false, false, "Low-dose aspirin for heart health"],
  ["Aspirin 325mg (Strip of 10)", "Aspirin 325mg", "Aspirin", "Sun Pharma", "OTC Medicines", "Strip", "10 tablets", 25, false, false, "Pain reliever and blood thinner"],
  ["Ibuprofen 400mg (Strip of 10)", "Ibuprofen 400mg", "Ibuprofen", "Sun Pharma", "OTC Medicines", "Strip", "10 tablets", 22, false, true, "NSAID for pain and inflammation"],
  ["Ibuprofen 600mg (Strip of 10)", "Ibuprofen 600mg", "Ibuprofen", "Cipla", "OTC Medicines", "Strip", "10 tablets", 32, false, true, "Higher strength NSAID"],
  ["Naproxen 500mg (Strip of 10)", "Naproxen 500mg", "Naproxen", "Sun Pharma", "OTC Medicines", "Strip", "10 tablets", 45, false, true, "Long-acting NSAID"],
  ["ORS Sachet (Pack of 5)", "Oral Rehydration Salts", "ORS", "WHO Standard", "OTC Medicines", "Pack", "5 sachets", 50, false, true, "Oral rehydration solution for dehydration"],
  ["ORS Apple Flavour (Pack of 4)", "Oral Rehydration Salts", "ORS", "Sun Pharma", "OTC Medicines", "Pack", "4 sachets", 60, false, true, "Flavored ORS for diarrhea management"],
  ["Benadryl Cough Syrup 100ml", "Diphenhydramine + Ammonium Chloride", "Diphenhydramine", "Johnson & Johnson", "OTC Medicines", "Bottle", "100 ml", 110, false, false, "Cough suppressant syrup"],
  ["Cough Syrup Ayurvedic 100ml", "Ayurvedic Cough Formula", "Herbal Cough Syrup", "Zandu", "OTC Medicines", "Bottle", "100 ml", 99, false, false, "Ayurvedic cough relief syrup"],
  ["Antacid Gel 200ml", "Aluminium Hydroxide + Magnesium Hydroxide", "Antacid", "Sun Pharma", "OTC Medicines", "Bottle", "200 ml", 65, false, true, "Liquid antacid for heartburn"],
  ["Pudin Hara (Strip of 15)", "Pudina Extract", "Pudina", "Dabur", "OTC Medicines", "Strip", "15 capsules", 35, false, false, "Natural digestive aid"],
  ["Loperamide 2mg (Strip of 10)", "Loperamide 2mg", "Loperamide", "Sun Pharma", "OTC Medicines", "Strip", "10 tablets", 25, false, true, "Anti-diarrheal medication"],
  ["Domperidone 10mg (Strip of 10)", "Domperidone 10mg", "Domperidone", "Sun Pharma", "OTC Medicines", "Strip", "10 tablets", 35, false, true, "Anti-nausea and prokinetic"],
  ["Bisacodyl 5mg (Strip of 10)", "Bisacodyl 5mg", "Bisacodyl", "Sun Pharma", "OTC Medicines", "Strip", "10 tablets", 28, false, true, "Laxative for constipation"],
  ["Chlorhexidine Mouthwash 250ml", "Chlorhexidine Gluconate 0.2%", "Chlorhexidine", "Sun Pharma", "OTC Medicines", "Bottle", "250 ml", 95, false, false, "Antibacterial mouthwash"],
  ["Povidone-Iodine Solution 100ml", "Povidone-Iodine 5%", "Povidone-Iodine", "Sun Pharma", "OTC Medicines", "Bottle", "100 ml", 75, false, false, "Antiseptic for wounds"],
  ["Dextromethorphan Syrup 100ml", "Dextromethorphan Hydrobromide", "Dextromethorphan", "Cipla", "OTC Medicines", "Bottle", "100 ml", 85, false, false, "Cough suppressant syrup"],
  ["Ambroxol Syrup 100ml", "Ambroxol Hydrochloride", "Ambroxol", "Mankind", "OTC Medicines", "Bottle", "100 ml", 65, false, false, "Mucolytic cough syrup"],
  ["Deflazacort 6mg (Strip of 10)", "Deflazacort 6mg", "Deflazacort", "Sun Pharma", "OTC Medicines", "Strip", "10 tablets", 95, false, false, "Corticosteroid for inflammation"],
  ["Prednisolone 5mg (Strip of 10)", "Prednisolone 5mg", "Prednisolone", "Sun Pharma", "OTC Medicines", "Strip", "10 tablets", 45, false, true, "Corticosteroid"],
  ["Hydrocortisone Cream 1% (Tube of 15g)", "Hydrocortisone 1%", "Hydrocortisone", "Sun Pharma", "OTC Medicines", "Tube", "15 g", 45, false, true, "Topical steroid for skin inflammation"],
  ["Clotrimazole Cream 1% (Tube of 15g)", "Clotrimazole 1%", "Clotrimazole", "Sun Pharma", "OTC Medicines", "Tube", "15 g", 55, false, true, "Antifungal cream"],
  ["Mupirocin Ointment 2% (Tube of 10g)", "Mupirocin 2%", "Mupirocin", "Sun Pharma", "OTC Medicines", "Tube", "10 g", 85, false, false, "Topical antibiotic ointment"],
  ["Calamine Lotion 100ml", "Calamine 8%", "Calamine", "Sun Pharma", "OTC Medicines", "Bottle", "100 ml", 65, false, false, "Soothing lotion for skin irritation"],
  ["Electral Powder (Pack of 5)", "Sodium Chloride + Potassium Chloride + Sodium Citrate + Dextrose", "ORS", "Cipla", "OTC Medicines", "Pack", "5 sachets", 55, false, true, "WHO ORS for dehydration"],
  ["Strepsils Lozenges (Pack of 16)", "Amylmetacresol + Dichlorobenzyl Alcohol", "Throat Lozenge", "Reckitt", "OTC Medicines", "Pack", "16 lozenges", 75, false, false, "Medicated throat lozenges"],
  ["Vicks VapoRub 25ml", "Camphor + Menthol + Eucalyptus Oil", "Vaporub", "Procter & Gamble", "OTC Medicines", "Jar", "25 ml", 95, false, false, "Chest rub for cold relief"],
  ["Iodex 25g", "Iodine + Methyl Salicylate", "Pain Balm", "Sun Pharma", "OTC Medicines", "Tube", "25 g", 85, false, false, "Pain relief balm"],
  ["Amrutanjan 30g", "Menthol + Camphor + Eucalyptus", "Pain Balm", "Amrutanjan", "OTC Medicines", "Jar", "30 g", 65, false, false, "Pain relief ointment"],
  ["Digene Antacid Tablet (Strip of 15)", "Aluminium Hydroxide + Magnesium Hydroxide + Simethicone", "Antacid", "Abbott", "OTC Medicines", "Strip", "15 tablets", 35, false, false, "Chewable antacid tablets"],
  ["Eno Lemon 5g (Pack of 5)", "Sodium Bicarbonate + Citric Acid + Anhydrous Sodium Carbonate", "Antacid", "GSK", "OTC Medicines", "Pack", "5 sachets", 45, false, false, "Effervescent antacid"],
  ["Saridon (Strip of 10)", "Paracetamol + Propyphenazone + Caffeine", "Pain Relief", "Bayer", "OTC Medicines", "Strip", "10 tablets", 25, false, false, "Combination painkiller"],
  ["Disprin (Strip of 10)", "Aspirin + Anhydrous Citric Acid + Calcium Carbonate", "Aspirin", "Reckitt", "OTC Medicines", "Strip", "10 tablets", 18, false, false, "Soluble aspirin for pain"],
  ["Avil 25mg (Strip of 10)", "Pheniramine Maleate 25mg", "Pheniramine", "Sanofi", "OTC Medicines", "Strip", "10 tablets", 22, false, false, "Antihistamine for allergies"],
  ["Calpol 500mg (Strip of 15)", "Paracetamol 500mg", "Paracetamol", "GSK", "OTC Medicines", "Strip", "15 tablets", 32, false, false, "Pediatric paracetamol"],
  ["Crocin Cold & Flu (Strip of 10)", "Paracetamol + Caffeine + Phenylephrine", "Cold Medicine", "GSK", "OTC Medicines", "Strip", "10 tablets", 45, false, false, "Cold and flu relief"],
  ["DCold Total (Strip of 10)", "Paracetamol + Caffeine + Phenylephrine", "Cold Medicine", "Sun Pharma", "OTC Medicines", "Strip", "10 tablets", 38, false, false, "Cold and flu medication"],
  ["Sinarest (Strip of 10)", "Paracetamol + Phenylephrine + Caffeine", "Cold Medicine", "Sun Pharma", "OTC Medicines", "Strip", "10 tablets", 42, false, false, "Nasal decongestant"],
  ["Volini Gel 50g", "Diclofenac Diethylamine + Linseed Oil + Methyl Salicylate + Menthol", "Pain Gel", "Sun Pharma", "OTC Medicines", "Tube", "50 g", 135, false, false, "Topical pain relief gel"],
  ["Moov Gel 50g", "Diclofenac + Menthol + Eucalyptus", "Pain Gel", "Reckitt", "OTC Medicines", "Tube", "50 g", 125, false, false, "Pain relief spray"],
  ["Iodex Pain Relief 50g", "Diclofenac + Menthol", "Pain Gel", "Sun Pharma", "OTC Medicines", "Tube", "50 g", 115, false, false, "Joint and muscle pain gel"],
  ["Strepsils Honey & Lemon (Pack of 16)", "Amylmetacresol + Dichlorobenzyl Alcohol", "Throat Lozenge", "Reckitt", "OTC Medicines", "Pack", "16 lozenges", 70, false, false, "Honey lemon throat lozenges"],
  ["Honeytuss Cough Syrup 100ml", "Herbal Cough Formula", "Cough Syrup", "Dabur", "OTC Medicines", "Bottle", "100 ml", 85, false, false, "Natural honey-based cough syrup"],
  ["Wokadine Solution 100ml", "Povidone-Iodine 10%", "Povidone-Iodine", "Wockhardt", "OTC Medicines", "Bottle", "100 ml", 85, false, false, "Surgical antiseptic"],

  // === WELLNESS & SUPPLEMENTS (80) ===
  ["Vitamin C 1000mg (Bottle of 30)", "Ascorbic Acid 1000mg", "Vitamin C", "Himalaya", "Wellness & Supplements", "Bottle", "30 tablets", 180, false, false, "Immune support vitamin C"],
  ["Vitamin C 500mg (Bottle of 60)", "Ascorbic Acid 500mg", "Vitamin C", "Calvin", "Wellness & Supplements", "Bottle", "60 tablets", 120, false, true, "Daily vitamin C supplement"],
  ["Vitamin D3 60000 IU (Strip of 4)", "Cholecalciferol 60000 IU", "Vitamin D3", "Mankind", "Wellness & Supplements", "Strip", "4 capsules", 125, false, false, "High-strength vitamin D3"],
  ["Vitamin D3 1000 IU (Bottle of 60)", "Cholecalciferol 1000 IU", "Vitamin D3", "Calvin", "Wellness & Supplements", "Bottle", "60 capsules", 180, false, true, "Daily vitamin D supplement"],
  ["Vitamin B12 1500mcg (Bottle of 30)", "Methylcobalamin 1500mcg", "Vitamin B12", "Calvin", "Wellness & Supplements", "Bottle", "30 tablets", 150, false, true, "Vitamin B12 for energy"],
  ["Vitamin B12 Injection 1ml", "Methylcobalamin 500mcg", "Vitamin B12", "Sun Pharma", "Wellness & Supplements", "Vial", "1 ml", 45, false, true, "B12 injection"],
  ["B-Complex Capsules (Bottle of 30)", "Vitamin B1 + B2 + B6 + B12 + Niacinamide + Folic Acid", "B-Complex", "Calvin", "Wellness & Supplements", "Bottle", "30 capsules", 75, false, true, "Complete B-vitamin complex"],
  ["B-Complex with Folic Acid (Bottle of 60)", "B-Complex + Folic Acid", "B-Complex", "Mankind", "Wellness & Supplements", "Bottle", "60 tablets", 95, false, true, "B-vitamins with folic acid"],
  ["Multivitamin Capsules (Bottle of 60)", "Multivitamin & Minerals", "Multivitamin", "Dabur", "Wellness & Supplements", "Bottle", "60 capsules", 380, false, false, "Complete daily multivitamin"],
  ["Multivitamin Men (Bottle of 60)", "Multivitamin for Men", "Multivitamin", "Revital", "Wellness & Supplements", "Bottle", "60 capsules", 450, false, false, "Men's daily multivitamin"],
  ["Multivitamin Women (Bottle of 60)", "Multivitamin for Women", "Multivitamin", "Wellwoman", "Wellness & Supplements", "Bottle", "60 capsules", 480, false, false, "Women's daily multivitamin"],
  ["Omega-3 Fish Oil (Bottle of 60)", "Omega-3 Fatty Acids 1000mg", "Omega-3", "Himalaya", "Wellness & Supplements", "Bottle", "60 softgels", 350, false, false, "Heart-healthy omega-3 supplement"],
  ["Omega-3 Triple Strength (Bottle of 60)", "Omega-3 1000mg + EPA 690mg + DHA 250mg", "Omega-3", "Carbamide Forte", "Wellness & Supplements", "Bottle", "60 softgels", 650, false, false, "High-strength omega-3"],
  ["Calcium 500mg + Vitamin D3 (Bottle of 30)", "Calcium Carbonate 500mg + Vitamin D3 250 IU", "Calcium", "Calvin", "Wellness & Supplements", "Bottle", "30 tablets", 120, false, true, "Calcium with vitamin D"],
  ["Calcium + Magnesium + Zinc (Bottle of 60)", "Calcium + Magnesium + Zinc + Vitamin D3", "Calcium", "HealthVit", "Wellness & Supplements", "Bottle", "60 tablets", 350, false, false, "Bone health supplement"],
  ["Iron + Folic Acid (Bottle of 30)", "Iron + Folic Acid", "Iron", "Livcare", "Wellness & Supplements", "Bottle", "30 tablets", 72, false, true, "Iron supplement for anemia"],
  ["Iron + Vitamin C (Bottle of 60)", "Iron + Vitamin C", "Iron", "Calvin", "Wellness & Supplements", "Bottle", "60 tablets", 180, false, true, "Iron with vitamin C for absorption"],
  ["Folic Acid 5mg (Strip of 10)", "Folic Acid 5mg", "Folic Acid", "Sun Pharma", "Wellness & Supplements", "Strip", "10 tablets", 25, false, true, "Folic acid supplement"],
  ["Zinc 50mg (Bottle of 60)", "Zinc Gluconate 50mg", "Zinc", "Calvin", "Wellness & Supplements", "Bottle", "60 tablets", 150, false, true, "Zinc for immune support"],
  ["Zinc + Vitamin C (Bottle of 60)", "Zinc + Vitamin C", "Zinc", "HealthVit", "Wellness & Supplements", "Bottle", "60 tablets", 250, false, false, "Immune support combination"],
  ["Protein Powder 500g", "Whey Protein", "Protein", "Himalaya", "Wellness & Supplements", "Jar", "500 g", 899, false, false, "High-quality protein supplement"],
  ["Protein Powder Chocolate 1kg", "Whey Protein Chocolate", "Protein", "MuscleBlaze", "Wellness & Supplements", "Jar", "1 kg", 1899, false, false, "Chocolate whey protein"],
  ["Glucosamine 1500mg (Bottle of 60)", "Glucosamine Sulphate 1500mg", "Glucosamine", "Himalaya", "Wellness & Supplements", "Bottle", "60 tablets", 550, false, false, "Joint health supplement"],
  ["Glucosamine + Chondroitin (Bottle of 60)", "Glucosamine + Chondroitin + MSM", "Glucosamine", "Carbamide Forte", "Wellness & Supplements", "Bottle", "60 tablets", 650, false, false, "Joint support formula"],
  ["Biotin 10000mcg (Bottle of 60)", "Biotin 10000mcg", "Biotin", "HealthVit", "Wellness & Supplements", "Bottle", "60 tablets", 350, false, false, "Hair and nail health"],
  ["Collagen Powder 200g", "Marine Collagen Peptides", "Collagen", "Himalayan Organics", "Wellness & Supplements", "Jar", "200 g", 899, false, false, "Skin and joint collagen"],
  ["Coenzyme Q10 100mg (Bottle of 60)", "CoQ10 100mg", "CoQ10", "Carbamide Forte", "Wellness & Supplements", "Bottle", "60 softgels", 750, false, false, "Heart health antioxidant"],
  ["Magnesium 400mg (Bottle of 60)", "Magnesium Oxide 400mg", "Magnesium", "HealthVit", "Wellness & Supplements", "Bottle", "60 tablets", 280, false, false, "Muscle and nerve support"],
  ["Selenium 200mcg (Bottle of 60)", "Selenium 200mcg", "Selenium", "HealthVit", "Wellness & Supplements", "Bottle", "60 tablets", 320, false, false, "Antioxidant mineral"],
  ["Vitamin E 400 IU (Bottle of 60)", "Vitamin E 400 IU", "Vitamin E", "Calvin", "Wellness & Supplements", "Bottle", "60 softgels", 250, false, true, "Skin and antioxidant vitamin"],
  ["Spirulina 500mg (Bottle of 60)", "Spirulina 500mg", "Spirulina", "Himalaya", "Wellness & Supplements", "Bottle", "60 tablets", 380, false, false, "Natural superfood supplement"],
  ["Revital H Capsules (Bottle of 30)", "Ginseng + Multivitamins + Minerals", "Ginseng", "Sun Pharma", "Wellness & Supplements", "Bottle", "30 capsules", 375, false, false, "Daily health supplement"],
  ["Revital H Woman (Bottle of 30)", "Ginseng + Multivitamins for Women", "Ginseng", "Sun Pharma", "Wellness & Supplements", "Bottle", "30 capsules", 425, false, false, "Women's health supplement"],
  ["Horlicks Protein Plus 400g", "Whey + Soy Protein", "Protein", "Horlicks", "Wellness & Supplements", "Jar", "400 g", 599, false, false, "Protein-rich nutrition drink"],
  ["Bournvita 500g", "Malt + Cocoa + Vitamins", "Malt Drink", "Mondelez", "Wellness & Supplements", "Jar", "500 g", 230, false, false, "Chocolate malt drink mix"],
  ["Complan 500g", "Milk Protein + 34 Vital Nutrients", "Nutrition Drink", "Heinz", "Wellness & Supplements", "Jar", "500 g", 275, false, false, "Complete nutrition drink"],
  ["Boost 500g", "Malt + Protein + Vitamins", "Malt Drink", "Nestle", "Wellness & Supplements", "Jar", "500 g", 255, false, false, "Energy drink mix"],
  ["Ensure 400g", "Balanced Nutrition", "Nutrition Drink", "Abbott", "Wellness & Supplements", "Jar", "400 g", 545, false, false, "Complete balanced nutrition"],
  ["Protinex 400g", "Protein + Nutrients", "Nutrition Drink", "Protinex", "Wellness & Supplements", "Jar", "400 g", 475, false, false, "High-protein nutrition"],
  ["Glucon-D 500g", "Glucose + Vitamin C", "Glucose", "Heinz", "Wellness & Supplements", "Jar", "500 g", 95, false, false, "Instant energy drink"],
  ["Tang Orange 500g", "Fortified Drink Mix", "Drink Mix", "Mondelez", "Wellness & Supplements", "Jar", "500 g", 125, false, false, "Orange flavored drink"],
  ["Rasna 500g", "Fruit Drink Mix", "Drink Mix", "Rasna", "Wellness & Supplements", "Jar", "500 g", 99, false, false, "Mango flavored drink mix"],
  ["PediaSure 400g", "Complete Nutrition for Kids", "Nutrition Drink", "Abbott", "Wellness & Supplements", "Jar", "400 g", 595, false, false, "Growth supplement for children"],
  ["Spirulina Tablets 500mg (Bottle of 100)", "Spirulina 500mg", "Spirulina", "Inlife", "Wellness & Supplements", "Bottle", "100 tablets", 450, false, false, "Natural algae supplement"],
  ["L-Arginine 1000mg (Bottle of 60)", "L-Arginine 1000mg", "L-Arginine", "Carbamide Forte", "Wellness & Supplements", "Bottle", "60 tablets", 550, false, false, "Nitric oxide booster"],
  ["L-Carnitine 500mg (Bottle of 60)", "L-Carnitine Tartrate 500mg", "L-Carnitine", "MuscleBlaze", "Wellness & Supplements", "Bottle", "60 tablets", 650, false, false, "Fat metabolism supplement"],
  ["Creatine Monohydrate 250g", "Creatine Monohydrate", "Creatine", "MuscleBlaze", "Wellness & Supplements", "Jar", "250 g", 799, false, false, "Muscle energy supplement"],
  ["Mass Gainer 1kg Chocolate", "Carbs + Protein + Vitamins", "Mass Gainer", "MuscleBlaze", "Wellness & Supplements", "Jar", "1 kg", 1299, false, false, "Weight gain supplement"],
  ["Whey Isolate 500g", "Whey Protein Isolate", "Whey Isolate", "Optimum Nutrition", "Wellness & Supplements", "Jar", "500 g", 2499, false, false, "Pure protein isolate"],
  ["Multivitamin Gummies (Bottle of 60)", "Multivitamin Gummies", "Multivitamin", "HealthKart", "Wellness & Supplements", "Bottle", "60 gummies", 399, false, false, "Tasty multivitamin gummies"],
  ["Apple Cider Vinegar 500ml", "Apple Cider Vinegar with Mother", "ACV", "HealthVit", "Wellness & Supplements", "Bottle", "500 ml", 350, false, false, "Natural health tonic"],
  ["Amla Juice 500ml", "Indian Gooseberry Juice", "Amla", "Baidyanath", "Wellness & Supplements", "Bottle", "500 ml", 180, false, false, "Vitamin C rich amla juice"],
  ["Aloe Vera Juice 500ml", "Aloe Vera Extract", "Aloe Vera", "Patanjali", "Wellness & Supplements", "Bottle", "500 ml", 150, false, false, "Digestive health juice"],
  ["Wheatgrass Juice 500ml", "Wheatgrass Extract", "Wheatgrass", "Himalaya", "Wellness & Supplements", "Bottle", "500 ml", 250, false, false, "Detox supplement"],
  ["Noni Juice 500ml", "Noni Fruit Extract", "Noni", "Baidyanath", "Wellness & Supplements", "Bottle", "500 ml", 280, false, false, "Antioxidant juice"],
  ["Triphala Juice 500ml", "Amla + Haritaki + Bibhitaki", "Triphala", "Dabur", "Wellness & Supplements", "Bottle", "500 ml", 165, false, false, "Digestive detox juice"],
  ["Ashwagandha Capsules 500mg (Bottle of 60)", "Withania Somnifera 500mg", "Ashwagandha", "Himalaya", "Wellness & Supplements", "Bottle", "60 capsules", 320, false, false, "Stress relief adaptogen"],
  ["Ashwagandha Powder 100g", "Withania Somnifera", "Ashwagandha", "Organic India", "Wellness & Supplements", "Jar", "100 g", 250, false, false, "Pure ashwagandha powder"],
  ["Shilajit Capsules 500mg (Bottle of 60)", "Shilajit Extract", "Shilajit", "Dabur", "Wellness & Supplements", "Bottle", "60 capsules", 399, false, false, "Energy and vitality supplement"],
  ["Ginseng Capsules 500mg (Bottle of 60)", "Panax Ginseng", "Ginseng", "Himalaya", "Wellness & Supplements", "Bottle", "60 capsules", 450, false, false, "Energy and stamina booster"],
  ["Ginkgo Biloba 60mg (Bottle of 60)", "Ginkgo Biloba Extract", "Ginkgo", "HealthVit", "Wellness & Supplements", "Bottle", "60 tablets", 380, false, false, "Brain health supplement"],
  ["Saw Palmetto 320mg (Bottle of 60)", "Saw Palmetto Extract", "Saw Palmetto", "Himalayan Organics", "Wellness & Supplements", "Bottle", "60 softgels", 550, false, false, "Prostate health supplement"],
  ["Fenugreek Extract 500mg (Bottle of 60)", "Fenugreek Extract", "Fenugreek", "HealthVit", "Wellness & Supplements", "Bottle", "60 capsules", 350, false, false, "Blood sugar support"],
  ["Turmeric Curcumin 95% (Bottle of 60)", "Curcumin 95% Extract", "Curcumin", "Himalayan Organics", "Wellness & Supplements", "Bottle", "60 capsules", 450, false, false, "Anti-inflammatory curcumin"],
  ["Garlic Extract 500mg (Bottle of 60)", "Garlic Extract", "Garlic", "HealthVit", "Wellness & Supplements", "Bottle", "60 softgels", 320, false, false, "Heart health supplement"],
  ["Flaxseed Oil 1000mg (Bottle of 60)", "Flaxseed Oil", "Flaxseed Oil", "HealthVit", "Wellness & Supplements", "Bottle", "60 softgels", 380, false, false, "Plant-based omega-3"],
  ["Evening Primrose Oil 1000mg (Bottle of 60)", "Evening Primrose Oil", "EPO", "Himalayan Organics", "Wellness & Supplements", "Bottle", "60 softgels", 550, false, false, "Women's health supplement"],
  ["Probiotics 10 Billion CFU (Bottle of 30)", "Lactobacillus + Bifidobacterium", "Probiotics", "Carbamide Forte", "Wellness & Supplements", "Bottle", "30 capsules", 650, false, false, "Gut health probiotics"],
  ["Digestive Enzymes (Bottle of 60)", "Amylase + Protease + Lipase", "Enzymes", "HealthVit", "Wellness & Supplements", "Bottle", "60 tablets", 350, false, false, "Digestive support"],
  ["Fiber Supplement 100g", "Psyllium Husk", "Fiber", "Organic India", "Wellness & Supplements", "Jar", "100 g", 180, false, false, "Dietary fiber supplement"],
  ["Melatonin 3mg (Bottle of 60)", "Melatonin 3mg", "Melatonin", "HealthVit", "Wellness & Supplements", "Bottle", "60 tablets", 450, false, false, "Sleep aid supplement"],
  ["5-HTP 100mg (Bottle of 60)", "5-Hydroxytryptophan", "5-HTP", "Himalayan Organics", "Wellness & Supplements", "Bottle", "60 capsules", 550, false, false, "Mood and sleep support"],
  ["L-Theanine 200mg (Bottle of 60)", "L-Theanine", "L-Theanine", "Carbamide Forte", "Wellness & Supplements", "Bottle", "60 capsules", 480, false, false, "Relaxation amino acid"],
  ["Ashwagandha KSM-66 600mg (Bottle of 60)", "Ashwagandha KSM-66", "Ashwagandha", "Himalayan Organics", "Wellness & Supplements", "Bottle", "60 capsules", 650, false, false, "Premium ashwagandha extract"],
  ["Moringa Capsules 500mg (Bottle of 60)", "Moringa Oleifera", "Moringa", "Organic India", "Wellness & Supplements", "Bottle", "60 capsules", 380, false, false, "Nutrient-dense superfood"],
  ["Chlorella 500mg (Bottle of 60)", "Chlorella Vulgaris", "Chlorella", "HealthVit", "Wellness & Supplements", "Bottle", "60 tablets", 450, false, false, "Detox algae supplement"],
  ["Chia Seeds 500g", "Chia Seeds", "Chia Seeds", "Organic India", "Wellness & Supplements", "Pack", "500 g", 350, false, false, "Omega-3 rich seeds"],

  // === PERSONAL CARE (60) ===
  ["Hand Sanitizer 500ml", "Ethyl Alcohol 70%", "Hand Sanitizer", "Dettol", "Personal Care", "Bottle", "500 ml", 199, false, false, "Antibacterial hand sanitizer"],
  ["Hand Sanitizer 100ml", "Ethyl Alcohol 70%", "Hand Sanitizer", "Dettol", "Personal Care", "Bottle", "100 ml", 55, false, false, "Pocket hand sanitizer"],
  ["Antiseptic Liquid 250ml", "Chloroxylenol", "Antiseptic", "Dettol", "Personal Care", "Bottle", "250 ml", 145, false, false, "Multi-purpose antiseptic"],
  ["Antiseptic Liquid 500ml", "Chloroxylenol", "Antiseptic", "Savlon", "Personal Care", "Bottle", "500 ml", 199, false, false, "First aid antiseptic"],
  ["Face Wash Neem 100ml", "Neem Extract", "Face Wash", "Himalaya", "Personal Care", "Tube", "100 ml", 125, false, false, "Neem face wash for acne"],
  ["Face Wash Vitamin C 100ml", "Vitamin C", "Face Wash", "Mamaearth", "Personal Care", "Tube", "100 ml", 199, false, false, "Brightening face wash"],
  ["Face Wash Salicylic Acid 100ml", "Salicylic Acid 2%", "Face Wash", "Plum", "Personal Care", "Tube", "100 ml", 245, false, false, "Acne control face wash"],
  ["Moisturizer 100ml", "Hyaluronic Acid", "Moisturizer", "Cetaphil", "Personal Care", "Tube", "100 ml", 450, false, false, "Daily face moisturizer"],
  ["Moisturizing Cream 50g", "Ceramides", "Moisturizer", "Sebamed", "Personal Care", "Tube", "50 g", 595, false, false, "Sensitive skin moisturizer"],
  ["Sunscreen SPF 50 50ml", "SPF 50 PA+++", "Sunscreen", "Lotus Herbals", "Personal Care", "Tube", "50 ml", 395, false, false, "High-protection sunscreen"],
  ["Sunscreen SPF 30 50ml", "SPF 30 PA++", "Sunscreen", "Mamaearth", "Personal Care", "Tube", "50 ml", 295, false, false, "Daily sunscreen"],
  ["Shampoo Anti-Dandruff 340ml", "Zinc Pyrithione", "Shampoo", "Head & Shoulders", "Personal Care", "Bottle", "340 ml", 315, false, false, "Anti-dandruff shampoo"],
  ["Shampoo Onion 250ml", "Onion Extract", "Shampoo", "Mamaearth", "Personal Care", "Bottle", "250 ml", 249, false, false, "Hair growth shampoo"],
  ["Shampoo Herbal 400ml", "Herbal Extracts", "Shampoo", "Dabur", "Personal Care", "Bottle", "400 ml", 195, false, false, "Herbal hair cleanser"],
  ["Conditioner 200ml", "Argan Oil", "Conditioner", "WOW", "Personal Care", "Bottle", "200 ml", 295, false, false, "Argan oil conditioner"],
  ["Hand Cream 50g", "Shea Butter", "Hand Cream", "Vaseline", "Personal Care", "Tube", "50 g", 125, false, false, "Intensive hand cream"],
  ["Lip Balm SPF 15", "SPF 15 + Vitamin E", "Lip Balm", "Nivea", "Personal Care", "Stick", "4.8 g", 95, false, false, "Moisturizing lip balm"],
  ["Body Wash 250ml", "Aloe Vera", "Body Wash", "Dove", "Personal Care", "Bottle", "250 ml", 245, false, false, "Moisturizing body wash"],
  ["Toothpaste 100g", "Fluoride", "Toothpaste", "Colgate", "Personal Care", "Tube", "100 g", 55, false, false, "Cavity protection toothpaste"],
  ["Toothpaste Sensitivity 75g", "Potassium Nitrate", "Toothpaste", "Sensodyne", "Personal Care", "Tube", "75 g", 125, false, false, "Sensitivity relief toothpaste"],
  ["Toothpaste Herbal 100g", "Herbal Extracts", "Toothpaste", "Dabur Red", "Personal Care", "Tube", "100 g", 45, false, false, "Ayurvedic toothpaste"],
  ["Toothpaste Ayurvedic 200g", "Ayurvedic Formula", "Toothpaste", "Patanjali Dant Kanti", "Personal Care", "Tube", "200 g", 75, false, false, "Herbal dental care"],
  ["Mouthwash 250ml", "Chlorhexidine", "Mouthwash", "Colgate", "Personal Care", "Bottle", "250 ml", 125, false, false, "Antibacterial mouthwash"],
  ["Face Serum Vitamin C 30ml", "Vitamin C 20%", "Serum", "Plum", "Personal Care", "Bottle", "30 ml", 495, false, false, "Brightening face serum"],
  ["Face Serum Niacinamide 30ml", "Niacinamide 10%", "Serum", "Mamaearth", "Personal Care", "Bottle", "30 ml", 449, false, false, "Pore-minimizing serum"],
  ["Face Mask Clay 100g", "Multani Mitti + Neem", "Face Mask", "Lotus Herbals", "Personal Care", "Jar", "100 g", 295, false, false, "Detox clay mask"],
  ["Toner Rose 200ml", "Rose Extract", "Toner", "Biotique", "Personal Care", "Bottle", "200 ml", 195, false, false, "Rose water toner"],
  ["Body Lotion 400ml", "Almond Oil", "Body Lotion", "Vaseline", "Personal Care", "Bottle", "400 ml", 295, false, false, "Daily body moisturizer"],
  ["Body Lotion Aloe 400ml", "Aloe Vera", "Body Lotion", "Nivea", "Personal Care", "Bottle", "400 ml", 275, false, false, "Aloe body lotion"],
  ["Deodorant Spray 150ml", "Aluminum-Free", "Deodorant", "Nivea", "Personal Care", "Bottle", "150 ml", 175, false, false, "Long-lasting deodorant"],
  ["Face Scrub 100g", "Walnut Shell", "Scrub", "Himalaya", "Personal Care", "Tube", "100 g", 145, false, false, "Exfoliating face scrub"],
  ["Hair Oil 100ml", "Coconut + Almond", "Hair Oil", "Parachute", "Personal Care", "Bottle", "100 ml", 95, false, false, "Pure coconut hair oil"],
  ["Hair Oil Amla 100ml", "Amla Extract", "Hair Oil", "Dabur Amla", "Personal Care", "Bottle", "100 ml", 75, false, false, "Amla hair oil"],
  ["Hair Serum 100ml", "Argan Oil", "Hair Serum", "WOW", "Personal Care", "Bottle", "100 ml", 345, false, false, "Frizz control serum"],
  ["Face Wash Gentle 100ml", "Glycerin", "Face Wash", "Cetaphil", "Personal Care", "Tube", "100 ml", 285, false, false, "Gentle cleanser"],
  ["Body Soap 75g (Pack of 3)", "Glycerin", "Soap", "Pears", "Personal Care", "Pack", "3 bars", 105, false, false, "Transparent glycerin soap"],
  ["Body Soap Antibacterial 75g (Pack of 3)", "Triclosan", "Soap", "Dettol", "Personal Care", "Pack", "3 bars", 125, false, false, "Antibacterial soap"],
  ["Body Soap Ayurvedic 75g (Pack of 3)", "Ayurvedic", "Soap", "Mysore Sandal", "Personal Care", "Pack", "3 bars", 115, false, false, "Sandal soap"],
  ["Body Soap Herbal 125g (Pack of 4)", "Herbal", "Soap", "Himalaya", "Personal Care", "Pack", "4 bars", 145, false, false, "Neem and tulsi soap"],
  ["Hair Color Black 60ml", "Ammonia-Free", "Hair Color", "Godrej", "Personal Care", "Bottle", "60 ml", 95, false, false, "Natural hair color"],
  ["Nail Polish Remover 100ml", "Acetone-Free", "Nail Polish Remover", "Lakme", "Personal Care", "Bottle", "100 ml", 55, false, false, "Gentle nail polish remover"],
  ["Cotton Pads (Pack of 80)", "100% Cotton", "Cotton Pads", "Johnson & Johnson", "Personal Care", "Pack", "80 pads", 85, false, false, "Soft cotton pads"],
  ["Hand Wash 500ml", "Antibacterial", "Hand Wash", "Dettol", "Personal Care", "Bottle", "500 ml", 165, false, false, "Liquid hand wash"],
  ["Body Wash Refreshing 250ml", "Mint", "Body Wash", "Lux", "Personal Care", "Bottle", "250 ml", 175, false, false, "Fresh body wash"],
  ["Face Cream Anti-Aging 50g", "Retinol", "Cream", "Olay", "Personal Care", "Jar", "50 g", 695, false, false, "Anti-aging face cream"],
  ["Face Cream fairness 50g", "Vitamin B3", "Cream", "Ponds", "Personal Care", "Jar", "50 g", 195, false, false, "Fairness cream"],
  ["Sunscreen Gel SPF 40 50g", "SPF 40 PA++", "Sunscreen", "Biotique", "Personal Care", "Tube", "50 g", 245, false, false, "Lightweight sunscreen gel"],
  ["Aloe Vera Gel 200g", "Pure Aloe Vera", "Aloe Gel", "Patanjali", "Personal Care", "Tube", "200 g", 95, false, false, "Multi-purpose aloe gel"],
  ["Face Tissue (Pack of 100)", "Soft Tissue", "Tissue", "Origami", "Personal Care", "Box", "100 sheets", 65, false, false, "Facial tissues"],
  ["Hand Cream Intensive 30g", "Glycerin", "Hand Cream", "Himalaya", "Personal Care", "Tube", "30 g", 75, false, false, "Repairing hand cream"],
  ["Body Scrub 200g", "Coffee", "Body Scrub", "Mcaffeine", "Personal Care", "Jar", "200 g", 395, false, false, "Coffee body scrub"],
  ["Face Wash Charcoal 100ml", "Activated Charcoal", "Face Wash", "Mcaffeine", "Personal Care", "Tube", "100 ml", 245, false, false, "Detox face wash"],
  ["Sunscreen SPF 60 30ml", "SPF 60 PA+++", "Sunscreen", "Neutrogena", "Personal Care", "Tube", "30 ml", 495, false, false, "Ultra-protection sunscreen"],
  ["Night Cream 50g", "Hyaluronic Acid", "Night Cream", "Lotus Herbals", "Personal Care", "Jar", "50 g", 345, false, false, "Repairing night cream"],
  ["Eye Cream 15g", "Caffeine", "Eye Cream", "Plum", "Personal Care", "Tube", "15 g", 395, false, false, "Under-eye cream"],
  ["Hair Mask 200g", "Keratin", "Hair Mask", "WOW", "Personal Care", "Jar", "200 g", 345, false, false, "Deep conditioning mask"],
  ["Body Butter 200g", "Shea Butter", "Body Butter", "The Body Shop", "Personal Care", "Jar", "200 g", 595, false, false, "Rich body butter"],
  ["Face Toner 200ml", "Green Tea", "Toner", "Plum", "Personal Care", "Bottle", "200 ml", 295, false, false, "Green tea toner"],
  ["Shampoo Dry Hair 340ml", "Argan Oil", "Shampoo", "Tresemme", "Personal Care", "Bottle", "340 ml", 345, false, false, "Moisturizing shampoo"],

  // === BABY CARE (40) ===
  ["Baby Diapers Medium (Pack of 30)", "Disposable Diapers Size M", "Diapers", "Pampers", "Baby Care", "Pack", "30 diapers", 499, false, false, "Soft absorbent diapers"],
  ["Baby Diapers Large (Pack of 28)", "Disposable Diapers Size L", "Diapers", "Pampers", "Baby Care", "Pack", "28 diapers", 549, false, false, "Large size diapers"],
  ["Baby Diapers Small (Pack of 36)", "Disposable Diapers Size S", "Diapers", "Huggies", "Baby Care", "Pack", "36 diapers", 475, false, false, "Newborn diapers"],
  ["Baby Diapers XL (Pack of 24)", "Disposable Diapers Size XL", "Diapers", "MamyPoko", "Baby Care", "Pack", "24 diapers", 599, false, false, "Extra large diapers"],
  ["Baby Wipes 72 Sheets", "Aloe Vera + Water", "Baby Wipes", "Johnson's Baby", "Baby Care", "Pack", "72 wipes", 175, false, false, "Gentle baby wipes"],
  ["Baby Wipes 80 Sheets", "Organic Cotton", "Baby Wipes", "Himalaya", "Baby Care", "Pack", "80 wipes", 199, false, false, "Herbal baby wipes"],
  ["Baby Lotion 200ml", "Moisturizing", "Baby Lotion", "Johnson's Baby", "Baby Care", "Bottle", "200 ml", 215, false, false, "Daily baby moisturizer"],
  ["Baby Shampoo 200ml", "No Tears Formula", "Baby Shampoo", "Johnson's Baby", "Baby Care", "Bottle", "200 ml", 195, false, false, "Gentle baby shampoo"],
  ["Baby Powder 200g", "Talc + Cornstarch", "Baby Powder", "Johnson's Baby", "Baby Care", "Bottle", "200 g", 175, false, false, "Soft baby powder"],
  ["Baby Oil 125ml", "Mineral Oil", "Baby Oil", "Johnson's Baby", "Baby Care", "Bottle", "125 ml", 165, false, false, "Massage baby oil"],
  ["Baby Soap 75g (Pack of 3)", "Glycerin + Milk", "Baby Soap", "Johnson's Baby", "Baby Care", "Pack", "3 bars", 145, false, false, "Gentle baby soap"],
  ["Baby Cream 50g", "Moisturizing", "Baby Cream", "Himalaya", "Baby Care", "Tube", "50 g", 125, false, false, "Soft baby cream"],
  ["Diaper Rash Cream 50g", "Zinc Oxide", "Diaper Rash Cream", "Himalaya", "Baby Care", "Tube", "50 g", 95, false, false, "Diaper rash protection"],
  ["Baby Food Stage 1 300g", "Rice Cereal", "Baby Food", "Nestle", "Baby Care", "Pack", "300 g", 245, false, false, "Infant rice cereal"],
  ["Baby Food Stage 2 300g", "Wheat Apple", "Baby Food", "Nestle", "Baby Care", "Pack", "300 g", 265, false, false, "Wheat apple cereal"],
  ["Cerelac Stage 2 300g", "Wheat Rice Mixed Fruit", "Baby Food", "Nestle", "Baby Care", "Pack", "300 g", 275, false, false, "Mixed fruit cereal"],
  ["Lactogen Stage 1 400g", "Infant Formula", "Baby Formula", "Nestle", "Baby Care", "Pack", "400 g", 445, false, false, "Infant milk formula"],
  ["Lactogen Stage 2 400g", "Follow-up Formula", "Baby Formula", "Nestle", "Baby Care", "Pack", "400 g", 465, false, false, "Follow-up formula"],
  ["Nestum Stage 2 300g", "Rice Vegetable", "Baby Food", "Nestle", "Baby Care", "Pack", "300 g", 255, false, false, "Rice vegetable cereal"],
  ["Farex Stage 1 400g", "Infant Formula", "Baby Formula", "Danone", "Baby Care", "Pack", "400 g", 425, false, false, "Infant nutrition"],
  ["Farex Stage 2 400g", "Follow-up Formula", "Baby Formula", "Danone", "Baby Care", "Pack", "400 g", 445, false, false, "Follow-up formula"],
  ["Baby Feeding Bottle 125ml", "BPA-Free", "Feeding Bottle", "Pigeon", "Baby Care", "Piece", "1 bottle", 295, false, false, "Anti-colic feeding bottle"],
  ["Baby Feeding Bottle 250ml", "BPA-Free Wide Neck", "Feeding Bottle", "Mee Mee", "Baby Care", "Piece", "1 bottle", 345, false, false, "Wide neck bottle"],
  ["Baby Feeding Bottle 150ml", "Glass", "Feeding Bottle", "Pigeon", "Baby Care", "Piece", "1 bottle", 395, false, false, "Glass feeding bottle"],
  ["Baby Nipple Shield", "Silicone", "Nipple Shield", "Pigeon", "Baby Care", "Piece", "1 shield", 195, false, false, "Breastfeeding shield"],
  ["Baby Pacifier 0-6 months", "Silicone", "Pacifier", "Mee Mee", "Baby Care", "Piece", "1 pacifier", 155, false, false, "Orthodontic pacifier"],
  ["Baby Teethers (Pack of 3)", "BPA-Free", "Teether", "Mee Mee", "Baby Care", "Pack", "3 teethers", 245, false, false, "Cooling teethers"],
  ["Baby Bath Tub", "Plastic", "Bath Tub", "Mee Mee", "Baby Care", "Piece", "1 tub", 595, false, false, "Baby bath tub"],
  ["Baby Thermometer", "Digital", "Thermometer", "Dr. Morepen", "Baby Care", "Piece", "1 thermometer", 195, false, false, "Baby digital thermometer"],
  ["Baby Nail Clipper", "Stainless Steel", "Nail Clipper", "Pigeon", "Baby Care", "Piece", "1 clipper", 145, false, false, "Baby nail clipper"],
  ["Baby Hair Brush", "Soft Bristle", "Hair Brush", "Johnson's Baby", "Baby Care", "Piece", "1 brush", 175, false, false, "Soft baby brush"],
  ["Baby Mosquito Net", "Foldable", "Mosquito Net", "Mee Mee", "Baby Care", "Piece", "1 net", 345, false, false, "Baby mosquito protection"],
  ["Baby Wipes Refill 120 Sheets", "Water Wipes", "Baby Wipes", "MamyPoko", "Baby Care", "Pack", "120 wipes", 245, false, false, "Extra gentle wipes"],
  ["Baby Diaper Pants Medium (Pack of 32)", "Pants Style", "Diaper Pants", "MamyPoko", "Baby Care", "Pack", "32 pants", 549, false, false, "Easy-wear diaper pants"],
  ["Baby Diaper Pants Large (Pack of 28)", "Pants Style", "Diaper Pants", "Pampers", "Baby Care", "Pack", "28 pants", 599, false, false, "Pants style diapers"],
  ["Baby Massage Oil 200ml", "Mustard + Almond", "Baby Oil", "Dabur", "Baby Care", "Bottle", "200 ml", 145, false, false, "Traditional baby oil"],
  ["Baby Shampoo 100ml", "Natural", "Baby Shampoo", "Mamaearth", "Baby Care", "Bottle", "100 ml", 199, false, false, "Tear-free natural shampoo"],
  ["Baby Wash 200ml", "Body + Hair", "Baby Wash", "Sebamed", "Baby Care", "Bottle", "200 ml", 395, false, false, "2-in-1 baby wash"],
  ["Baby Sunscreen SPF 30 50ml", "Mineral", "Baby Sunscreen", "Sebamed", "Baby Care", "Tube", "50 ml", 495, false, false, "Baby safe sunscreen"],

  // === DIABETES CARE (40) ===
  ["Glucometer with Test Strips", "Blood Glucose Monitor", "Glucometer", "Accu-Chek", "Diabetes Care", "Kit", "1 meter + 10 strips", 1299, false, false, "Blood glucose monitoring kit"],
  ["Glucometer Active", "Blood Glucose Meter", "Glucometer", "OneTouch", "Diabetes Care", "Kit", "1 meter + 10 strips", 999, false, false, "Simple glucose meter"],
  ["Glucometer Dr. Morepen", "Blood Glucose Monitor", "Glucometer", "Dr. Morepen", "Diabetes Care", "Kit", "1 meter + 25 strips", 699, false, false, "Affordable glucose meter"],
  ["Test Strips Accu-Chek (Pack of 50)", "Glucose Test Strips", "Test Strips", "Accu-Chek", "Diabetes Care", "Pack", "50 strips", 1149, false, false, "Compatible test strips"],
  ["Test Strips OneTouch (Pack of 50)", "Glucose Test Strips", "Test Strips", "OneTouch", "Diabetes Care", "Pack", "50 strips", 1049, false, false, "Select test strips"],
  ["Test Strips Dr. Morepen (Pack of 50)", "Glucose Test Strips", "Test Strips", "Dr. Morepen", "Diabetes Care", "Pack", "50 strips", 549, false, false, "BG-03 test strips"],
  ["Insulin Syringe 40 IU (Pack of 10)", "Single-use Insulin Syringe", "Insulin Syringe", "Abbott", "Diabetes Care", "Pack", "10 syringes", 135, false, false, "Sterile insulin syringe"],
  ["Insulin Syringe 100 IU (Pack of 10)", "Single-use Insulin Syringe", "Insulin Syringe", "Becton Dickinson", "Diabetes Care", "Pack", "10 syringes", 150, false, false, "Fine insulin syringe"],
  ["Lancets (Pack of 100)", "Sterile Lancets", "Lancets", "Accu-Chek", "Diabetes Care", "Pack", "100 lancets", 299, false, false, "Blood sampling lancets"],
  ["Diabetic Socks (Pair)", "Cotton + Elastane", "Diabetic Socks", "Dr. Trust", "Diabetes Care", "Pair", "2 socks", 299, false, false, "Non-binding diabetic socks"],
  ["Sugar-Free Gold 100 Tablets", "Aspartame", "Sugar Substitute", "Sugar Free", "Diabetes Care", "Bottle", "100 tablets", 175, false, false, "Low-calorie sweetener"],
  ["Sugar-Free Natura 100 Tablets", "Sucralose", "Sugar Substitute", "Sugar Free", "Diabetes Care", "Bottle", "100 tablets", 195, false, false, "Natural sugar substitute"],
  ["Diabetes Supplement Powder 200g", "Vitamin + Mineral + Fiber", "Diabetes Supplement", "Protinex", "Diabetes Care", "Jar", "200 g", 545, false, false, "Diabetes nutrition"],
  ["Diabetic Foot Cream 50g", "Urea + Glycerin", "Foot Cream", "Himalaya", "Diabetes Care", "Tube", "50 g", 145, false, false, "Diabetic foot care"],
  ["Ketone Test Strips (Pack of 50)", "Urinalysis Strips", "Ketone Strips", "Dr. Morepen", "Diabetes Care", "Pack", "50 strips", 299, false, false, "Urine ketone strips"],
  ["Insulin Cooler Bag", "Thermal", "Insulin Cooler", "Dr. Trust", "Diabetes Care", "Piece", "1 bag", 599, false, false, "Portable insulin storage"],
  ["Continuous Glucose Monitor", "CGM Sensor", "CGM", "Abbott", "Diabetes Care", "Kit", "1 sensor + transmitter", 3999, false, false, "Freestyle Libre sensor"],
  ["Glucometer Strips Accu-Chek (Pack of 25)", "Glucose Test Strips", "Test Strips", "Accu-Chek", "Diabetes Care", "Pack", "25 strips", 599, false, false, "25 test strips"],
  ["Glucometer Strips OneTouch (Pack of 25)", "Glucose Test Strips", "Test Strips", "OneTouch", "Diabetes Care", "Pack", "25 strips", 549, false, false, "25 select strips"],
  ["Lancets Dr. Morepen (Pack of 100)", "Sterile Lancets", "Lancets", "Dr. Morepen", "Diabetes Care", "Pack", "100 lancets", 199, false, false, "Universal lancets"],
  ["Insulin Pen NovoMix", "Insulin Aspart", "Insulin Pen", "Novo Nordisk", "Diabetes Care", "Pen", "1 pen + cartridge", 599, false, false, "Insulin delivery pen"],
  ["Insulin Cartridge Lantus", "Insulin Glargine", "Insulin", "Sanofi", "Diabetes Care", "Cartridge", "1 cartridge", 899, false, false, "Long-acting insulin"],
  ["Diabetic Cookies Sugar-Free (Pack of 6)", "Sugar-Free", "Diabetic Food", "Sunfeast", "Diabetes Care", "Pack", "6 packs", 180, false, false, "Sugar-free snacks"],
  ["Diabetic Atta 1kg", "Low GI Wheat Flour", "Diabetic Atta", "Aashirvaad", "Diabetes Care", "Pack", "1 kg", 99, false, false, "Low glycemic index flour"],
  ["Diabetic Jam Sugar-Free 200g", "No Added Sugar", "Diabetic Jam", "Mapro", "Diabetes Care", "Bottle", "200 g", 145, false, false, "Sugar-free fruit jam"],
  ["Blood Glucose Log Book", "Tracking Diary", "Log Book", "Accu-Chek", "Diabetes Care", "Piece", "1 book", 99, false, false, "Glucose tracking diary"],
  ["Diabetic Insoles", "Gel + Memory Foam", "Insoles", "Dr. Trust", "Diabetes Care", "Pair", "2 insoles", 399, false, false, "Comfort shoe insoles"],
  ["Glucometer Softclix Lancets (Pack of 200)", "Fine Lancets", "Lancets", "Accu-Chek", "Diabetes Care", "Pack", "200 lancets", 599, false, false, "Fine gauge lancets"],
  ["Sugar-Free Pellets 100g", "Stevia", "Sugar Substitute", "Organic India", "Diabetes Care", "Bottle", "100 g", 295, false, false, "Natural stevia sweetener"],
  ["Diabetic Biscuits Oats 200g", "Sugar-Free Oats", "Diabetic Biscuits", "Britannia", "Diabetes Care", "Pack", "200 g", 65, false, false, "Sugar-free oat biscuits"],
  ["Insulin Syringe 30G (Pack of 10)", "Ultra-Fine", "Insulin Syringe", "Becton Dickinson", "Diabetes Care", "Pack", "10 syringes", 165, false, false, "Ultra-fine insulin syringe"],
  ["Glucometer Lancing Device", "Spring-loaded", "Lancing Device", "Accu-Chek", "Diabetes Care", "Piece", "1 device", 199, false, false, "Adjustable lancing device"],
  ["Diabetic Multivitamin (Bottle of 60)", "B-Complex + Minerals", "Diabetic Vitamin", "HealthVit", "Diabetes Care", "Bottle", "60 tablets", 350, false, false, "Vitamins for diabetics"],
  ["Alpha Lipoic Acid 300mg (Bottle of 60)", "ALA 300mg", "ALA", "Carbamide Forte", "Diabetes Care", "Bottle", "60 capsules", 550, false, false, "Nerve health for diabetics"],
  ["Chromium Picolinate 200mcg (Bottle of 60)", "Chromium", "Chromium", "HealthVit", "Diabetes Care", "Bottle", "60 tablets", 350, false, false, "Blood sugar support"],
  ["Cinnamon Extract 500mg (Bottle of 60)", "Cinnamon", "Cinnamon", "Himalayan Organics", "Diabetes Care", "Bottle", "60 capsules", 380, false, false, "Natural blood sugar support"],
  ["Bitter Melon Extract 500mg (Bottle of 60)", "Bitter Melon", "Bitter Melon", "Organic India", "Diabetes Care", "Bottle", "60 capsules", 350, false, false, "Traditional diabetes support"],
  ["Gymnema Sylvestre 500mg (Bottle of 60)", "Gymnema", "Gymnema", "Himalaya", "Diabetes Care", "Bottle", "60 capsules", 380, false, false, "Sugar craving reducer"],
  ["Fenugreek Capsules 500mg (Bottle of 60)", "Fenugreek Extract", "Fenugreek", "HealthVit", "Diabetes Care", "Bottle", "60 capsules", 295, false, false, "Blood sugar management"],
  ["Berberine 500mg (Bottle of 60)", "Berberine HCl", "Berberine", "Himalayan Organics", "Diabetes Care", "Bottle", "60 capsules", 599, false, false, "Metabolic health supplement"],

  // === DEVICES & EQUIPMENT (30) ===
  ["Digital Thermometer", "Digital", "Thermometer", "Dr. Morepen", "Devices & Equipment", "Piece", "1 unit", 125, false, false, "Fast digital thermometer"],
  ["Infrared Thermometer", "Non-Contact", "Thermometer", "Dr. Trust", "Devices & Equipment", "Piece", "1 unit", 599, false, false, "No-touch forehead thermometer"],
  ["BP Monitor Digital", "Automatic", "BP Monitor", "Omron", "Devices & Equipment", "Piece", "1 unit", 1899, false, false, "Automatic blood pressure monitor"],
  ["BP Monitor Manual", "Aneroid", "BP Monitor", "Dr. Morepen", "Devices & Equipment", "Piece", "1 unit", 799, false, false, "Manual blood pressure monitor"],
  ["Pulse Oximeter", "Fingertip", "Pulse Oximeter", "Dr. Trust", "Devices & Equipment", "Piece", "1 unit", 999, false, false, "Blood oxygen + pulse monitor"],
  ["Nebulizer Compressor", "Electric", "Nebulizer", "Omron", "Devices & Equipment", "Piece", "1 unit", 1499, false, false, "Home nebulizer for respiratory"],
  ["Weighing Scale Digital", "Electronic", "Scale", "Dr. Morepen", "Devices & Equipment", "Piece", "1 unit", 599, false, false, "Digital body weight scale"],
  ["Weighing Scale Smart", "Bluetooth", "Scale", "Dr. Trust", "Devices & Equipment", "Piece", "1 unit", 1299, false, false, "Smart BMI scale"],
  ["Hot Water Bag", "Rubber", "Hot Water Bag", "Sun Pharma", "Devices & Equipment", "Piece", "1 unit", 199, false, false, "Classic hot water bottle"],
  ["Ice Bag", "Reusable", "Ice Bag", "Dr. Morepen", "Devices & Equipment", "Piece", "1 unit", 245, false, false, "Cold therapy ice bag"],
  ["Heating Pad", "Electric", "Heating Pad", "Dr. Trust", "Devices & Equipment", "Piece", "1 unit", 599, false, false, "Electric heat therapy pad"],
  ["TENS Machine", "Electronic", "TENS", "Omron", "Devices & Equipment", "Piece", "1 unit", 2499, false, false, "Pain relief TENS unit"],
  ["Wheelchair", "Foldable", "Wheelchair", "Karma", "Devices & Equipment", "Piece", "1 unit", 7999, false, false, "Folding mobility wheelchair"],
  ["Walking Stick", "Adjustable", "Walking Stick", "Dr. Trust", "Devices & Equipment", "Piece", "1 unit", 499, false, false, "Adjustable walking aid"],
["Walker", "Folding", "Walker", "Karma", "Devices & Equipment", "Piece", "1 unit", 999, false, false, "Folding walking frame"],
  ["Crutches", "Aluminum", "Crutches", "Karma", "Devices & Equipment", "Pair", "2 crutches", 1499, false, false, "Adjustable underarm crutches"],
  ["Stethoscope", "Dual-Head", "Stethoscope", "Dr. Morepen", "Devices & Equipment", "Piece", "1 unit", 599, false, false, "Professional stethoscope"],
  ["Glucometer Bluetooth", "Smart", "Glucometer", "Accu-Chek", "Devices & Equipment", "Kit", "1 meter + 10 strips", 1999, false, false, "Smart glucose meter with app"],
  ["Steam Vaporizer", "Electric", "Vaporizer", "Dr. Morepen", "Devices & Equipment", "Piece", "1 unit", 399, false, false, "Steam inhaler vaporizer"],
  ["Massager Handheld", "Electric", "Massager", "Dr. Trust", "Devices & Equipment", "Piece", "1 unit", 899, false, false, "Handheld body massager"],
  ["Massager Foot Spa", "Electric", "Foot Spa", "Dr. Trust", "Devices & Equipment", "Piece", "1 unit", 1999, false, false, "Foot spa bath massager"],
  ["Infrared Lamp", "Heat Therapy", "Infrared Lamp", "Omron", "Devices & Equipment", "Piece", "1 unit", 2499, false, false, "Infrared heat therapy lamp"],
  ["BP Cuff Large", "Extra Large", "BP Cuff", "Omron", "Devices & Equipment", "Piece", "1 cuff", 599, false, false, "Large BP monitor cuff"],
  ["Thermometer Ear", "Digital", "Ear Thermometer", "Omron", "Devices & Equipment", "Piece", "1 unit", 999, false, false, "In-ear digital thermometer"],
  ["Pulse Oximeter Pediatric", "Child Size", "Pulse Oximeter", "Dr. Trust", "Devices & Equipment", "Piece", "1 unit", 1199, false, false, "Child pulse oximeter"],
  ["First Aid Kit", "Complete", "First Aid Kit", "St John Ambulance", "Devices & Equipment", "Kit", "1 kit", 599, false, false, "Comprehensive first aid kit"],
  ["Bandage Crepe 10cm", "Cotton", "Bandage", "Datt Mediproducts", "Devices & Equipment", "Roll", "1 roll", 55, false, false, "Elastic crepe bandage"],
  ["Bandage Gauze 5cm", "Cotton", "Bandage", "Datt Mediproducts", "Devices & Equipment", "Roll", "1 roll", 25, false, false, "Sterile gauze bandage"],
  ["Cotton Roll 100g", "Absorbent", "Cotton", "Supreme Products", "Devices & Equipment", "Roll", "100 g", 45, false, false, "Absorbent cotton roll"],
  ["Surgical Tape 1 inch", "Micropore", "Surgical Tape", "3M", "Devices & Equipment", "Roll", "1 roll", 75, false, false, "Hypoallergenic surgical tape"],

  // === AYURVEDA (40) ===
  ["Chyawanprash 1kg", "Amla + 40 Herbs", "Chyawanprash", "Dabur", "Ayurveda", "Jar", "1 kg", 345, false, false, "Immunity booster Chyawanprash"],
  ["Chyawanprash Sugar-Free 500g", "Amla + Herbs", "Chyawanprash", "Dabur", "Ayurveda", "Jar", "500 g", 225, false, false, "Sugar-free immunity booster"],
  ["Chyawanprash 1kg", "Amla + Herbs", "Chyawanprash", "Patanjali", "Ayurveda", "Jar", "1 kg", 295, false, false, "Special Chyawanprash"],
  ["Triphala Tablets 500mg (Bottle of 60)", "Amla + Haritaki + Bibhitaki", "Triphala", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 195, false, false, "Digestive health tablets"],
  ["Triphala Churna 100g", "Triphala Powder", "Triphala", "Dabur", "Ayurveda", "Jar", "100 g", 95, false, false, "Ayurvedic digestive powder"],
  ["Ashwagandha Churna 100g", "Withania Somnifera", "Ashwagandha", "Patanjali", "Ayurveda", "Jar", "100 g", 125, false, false, "Stress relief powder"],
  ["Brahmi Tablets 500mg (Bottle of 60)", "Bacopa Monnieri", "Brahmi", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 195, false, false, "Memory and focus supplement"],
  ["Brahmi Oil 100ml", "Bacopa Monnieri", "Brahmi Oil", "Dabur", "Ayurveda", "Bottle", "100 ml", 145, false, false, "Hair and scalp oil"],
  ["Tulsi Drops 30ml", "Holy Basil Extract", "Tulsi", "Patanjali", "Ayurveda", "Bottle", "30 ml", 95, false, false, "Immunity tulsi drops"],
  ["Tulsi Tablets 500mg (Bottle of 60)", "Holy Basil", "Tulsi", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 175, false, false, "Respiratory health tablets"],
  ["Giloy Tablets 500mg (Bottle of 60)", "Tinospora Cordifolia", "Giloy", "Patanjali", "Ayurveda", "Bottle", "60 tablets", 155, false, false, "Immunity booster tablets"],
  ["Giloy Juice 500ml", "Tinospora Cordifolia", "Giloy", "Baidyanath", "Ayurveda", "Bottle", "500 ml", 195, false, false, "Immunity juice"],
  ["Amla Juice 1L", "Indian Gooseberry", "Amla", "Patanjali", "Ayurveda", "Bottle", "1 L", 225, false, false, "Vitamin C rich juice"],
  ["Amla Tablets 500mg (Bottle of 60)", "Emblica Officinalis", "Amla", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 175, false, false, "Natural vitamin C tablets"],
  ["Neem Tablets 500mg (Bottle of 60)", "Azadirachta Indica", "Neem", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 175, false, false, "Blood purifier tablets"],
  ["Neem Oil 100ml", "Azadirachta Indica", "Neem Oil", "Dabur", "Ayurveda", "Bottle", "100 ml", 125, false, false, "Skin care neem oil"],
  ["Turmeric Tablets 500mg (Bottle of 60)", "Curcuma Longa", "Turmeric", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 175, false, false, "Anti-inflammatory tablets"],
  ["Turmeric Powder 100g", "Curcuma Longa", "Turmeric", "Organic India", "Ayurveda", "Jar", "100 g", 95, false, false, "Organic turmeric powder"],
  ["Shatavari Tablets 500mg (Bottle of 60)", "Asparagus Racemosus", "Shatavari", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 225, false, false, "Women's health supplement"],
  ["Shatavari Churna 100g", "Asparagus Racemosus", "Shatavari", "Dabur", "Ayurveda", "Jar", "100 g", 125, false, false, "Female reproductive health"],
  ["Shilajit Capsules 500mg (Bottle of 30)", "Purified Shilajit", "Shilajit", "Patanjali", "Ayurveda", "Bottle", "30 capsules", 295, false, false, "Energy and vitality"],
  ["Shilajit Resin 20g", "Pure Shilajit", "Shilajit", "Baidyanath", "Ayurveda", "Jar", "20 g", 599, false, false, "Premium shilajit resin"],
  ["Arjuna Tablets 500mg (Bottle of 60)", "Terminalia Arjuna", "Arjuna", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 195, false, false, "Heart health supplement"],
  ["Arjuna Churna 100g", "Terminalia Arjuna", "Arjuna", "Dabur", "Ayurveda", "Jar", "100 g", 95, false, false, "Cardiac wellness powder"],
  ["Gokshura Tablets 500mg (Bottle of 60)", "Tribulus Terrestris", "Gokshura", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 225, false, false, "Kidney and vitality tablets"],
  ["Guduchi Tablets 500mg (Bottle of 60)", "Tinospora Cordifolia", "Guduchi", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 195, false, false, "Immunity and detox"],
  ["Haridra Tablets 500mg (Bottle of 60)", "Curcuma Longa", "Haridra", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 175, false, false, "Allergy and skin health"],
  ["Karela Tablets 500mg (Bottle of 60)", "Momordica Charantia", "Karela", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 175, false, false, "Blood sugar management"],
  ["Methi Tablets 500mg (Bottle of 60)", "Trigonella Foenum-Graecum", "Methi", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 175, false, false, "Diabetes and cholesterol"],
  ["Jamun Tablets 500mg (Bottle of 60)", "Syzygium Cumini", "Jamun", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 175, false, false, "Blood sugar support"],
  ["Punarnava Tablets 500mg (Bottle of 60)", "Boerhavia Diffusa", "Punarnava", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 195, false, false, "Kidney health supplement"],
  ["Liv 52 Tablets (Bottle of 100)", "Herbal Liver Formula", "Liver Supplement", "Himalaya", "Ayurveda", "Bottle", "100 tablets", 295, false, false, "Liver support supplement"],
  ["Liv 52 DS Tablets (Bottle of 60)", "Double Strength Liver Formula", "Liver Supplement", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 275, false, false, "Double strength liver care"],
  ["Cystone Tablets (Bottle of 60)", "Herbal Urinary Formula", "Urinary Supplement", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 245, false, false, "Kidney stone prevention"],
  ["Septilin Tablets (Bottle of 60)", "Herbal Immunity Formula", "Immunity", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 275, false, false, "Immunity booster"],
  ["Gasex Tablets (Bottle of 60)", "Herbal Digestive Formula", "Digestive", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 195, false, false, "Gas and bloating relief"],
  ["Pilex Tablets (Bottle of 60)", "Herbal Piles Formula", "Piles Medicine", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 225, false, false, "Hemorrhoid relief"],
  ["Geriforte Tablets (Bottle of 100)", "Herbal Stress Formula", "Stress Supplement", "Himalaya", "Ayurveda", "Bottle", "100 tablets", 345, false, false, "Stress and fatigue relief"],
  ["Abana Tablets (Bottle of 60)", "Herbal Cardiac Formula", "Heart Supplement", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 295, false, false, "Cholesterol management"],
  ["Mentat Tablets (Bottle of 60)", "Herbal Memory Formula", "Memory Supplement", "Himalaya", "Ayurveda", "Bottle", "60 tablets", 275, false, false, "Memory and cognitive support"],
];

async function seed() {
  console.log("🌱 Starting catalog seed...\n");

  // ── 1. Create Categories ──
  console.log("Creating categories...");
  const catMap = {};
  for (let i = 0; i < CATEGORIES.length; i++) {
    const c = CATEGORIES[i];
    const cat = await prisma.category.upsert({
      where: { slug: slugify(c.name) },
      update: {},
      create: {
        name: c.name,
        slug: slugify(c.name),
        description: c.desc,
        displayOrder: i,
        status: "active",
        visibility: "public",
      },
    });
    catMap[c.name] = cat;
  }
  console.log(`  ✓ Created ${Object.keys(catMap).length} categories`);

  // ── 2. Create Brands ──
  console.log("Creating brands...");
  const brandMap = {};
  for (let i = 0; i < BRANDS.length; i++) {
    const name = BRANDS[i];
    const slug = slugify(name);
    const brand = await prisma.brand.upsert({
      where: { slug },
      update: {},
      create: {
        name,
        slug,
        displayOrder: i,
        status: "active",
        visibility: "public",
      },
    });
    brandMap[name] = brand;
  }
  console.log(`  ✓ Created ${Object.keys(brandMap).length} brands`);

  // ── 3. Create Products ──
  console.log(`\nCreating ${PRODUCTS.length} products...`);
  let created = 0;
  let errors = 0;

  for (let i = 0; i < PRODUCTS.length; i++) {
    const p = PRODUCTS[i];
    const [name, composition, genericName, brandName, categoryName, unit, packSize, mrp, rx, generic, desc] = p;

    const slug = slugify(name);
    const brand = brandMap[brandName];
    const category = catMap[categoryName];

    if (!brand) {
      console.error(`  ✗ Brand not found: ${brandName} (product: ${name})`);
      errors++;
      continue;
    }
    if (!category) {
      console.error(`  ✗ Category not found: ${categoryName} (product: ${name})`);
      errors++;
      continue;
    }

    const sellingPrice = Math.round(mrp * 0.85 * 100) / 100; // 15% discount
    const baseDiscountPct = Math.round(((mrp - sellingPrice) / mrp) * 1000) / 10;
    const stock = 50 + Math.floor(Math.random() * 450);

    try {
      await prisma.product.upsert({
        where: { slug },
        update: {},
        create: {
          name,
          slug,
          sku: `SKU-${String(i + 1).padStart(4, "0")}`,
          shortDescription: desc,
          description: `${name} by ${brandName}. ${composition}. Pack: ${packSize}. ${desc}`,
          composition,
          manufacturer: brandName,
          genericName: generic ? genericName : null,
          prescriptionRequired: rx,
          isGeneric: generic,
          brandId: brand.id,
          categoryId: category.id,
          unit,
          packSize,
          mrp,
          sellingPrice,
          baseDiscountPct,
          maxDiscountPct: baseDiscountPct,
          stock,
          lowStockThreshold: 10,
          hsnCode: "30049099",
          displayOrder: i,
          isFeatured: i < 20,
          isBestSeller: i % 5 === 0,
          isTrending: i % 4 === 0,
          status: "active",
          visibility: "public",
        },
      });
      created++;
      if (created % 50 === 0) {
        console.log(`  ✓ Created ${created} products...`);
      }
    } catch (e) {
      console.error(`  ✗ Error creating ${name}: ${e.message}`);
      errors++;
    }
  }

  console.log(`\n  ✓ Created ${created} products (${errors} errors)`);

  // ── 4. Create delivery zones + payment methods + vouchers ──
  console.log("\nCreating delivery zones...");
  await prisma.deliveryZone.create({
    data: {
      name: "Mathura City",
      pincodes: JSON.stringify(["281001", "281004", "281005"]),
      localities: JSON.stringify(["Krishna Nagar", "Vrindavan", "Govind Nagar"]),
      minOrder: 0,
      deliveryCharge: 30,
      freeAbove: 499,
      estimatedHours: 24,
      isActive: true,
      displayOrder: 1,
    },
  });
  await prisma.deliveryZone.create({
    data: {
      name: "Mathura Surrounding",
      pincodes: JSON.stringify(["281002", "281003", "281006"]),
      localities: JSON.stringify(["Farah", "Chhata", "Baldeo"]),
      minOrder: 0,
      deliveryCharge: 50,
      freeAbove: 999,
      estimatedHours: 48,
      isActive: true,
      displayOrder: 2,
    },
  });
  console.log("  ✓ Created 2 delivery zones");

  console.log("Creating payment methods...");
  await prisma.paymentMethod.createMany({
    data: [
      { name: "Cash on Delivery", code: "cod", isActive: true, displayOrder: 1 },
      { name: "UPI", code: "upi", isActive: true, displayOrder: 2 },
      { name: "Razorpay", code: "razorpay", isActive: true, displayOrder: 3 },
      { name: "QR Code", code: "qr", isActive: true, displayOrder: 4 },
    ],
  });
  console.log("  ✓ Created 4 payment methods");

  console.log("Creating vouchers...");
  await prisma.voucher.create({
    data: {
      code: "WELCOME100",
      description: "Flat Rs. 100 off on first order above Rs. 500",
      amount: 100,
      scope: "cart",
      minOrder: 500,
      maxRedemptions: 1000,
      perCustomerLimit: 1,
      isActive: true,
    },
  });
  await prisma.voucher.create({
    data: {
      code: "SAVE100",
      description: "Flat Rs. 100 off on orders above Rs. 500",
      amount: 100,
      scope: "cart",
      minOrder: 500,
      maxRedemptions: 500,
      perCustomerLimit: 0,
      isActive: true,
    },
  });
  console.log("  ✓ Created 2 vouchers");

  // ── 5. Create health bundles ──
  console.log("Creating health bundles...");
  const allProducts = await prisma.product.findMany({
    where: { status: "active", visibility: "public" },
    select: { id: true, name: true, categoryId: true, category: { select: { name: true } } },
  });

  const otcProducts = allProducts.filter(p => p.category?.name === "OTC Medicines").slice(0, 3);
  const wellnessProducts = allProducts.filter(p => p.category?.name === "Wellness & Supplements").slice(0, 3);
  const diabetesProducts = allProducts.filter(p => p.category?.name === "Diabetes Care").slice(0, 3);

  if (otcProducts.length >= 2) {
    await prisma.healthBundle.create({
      data: {
        title: "Cold & Flu Kit",
        description: "Everything you need to fight off the seasonal cold",
        emoji: "🤧",
        gradient: "from-sky-50 to-cyan-100",
        accentColor: "text-sky-700",
        productIds: JSON.stringify(otcProducts.map(p => p.id)),
        discountPct: 5,
        displayOrder: 1,
        isActive: true,
      },
    });
  }
  if (wellnessProducts.length >= 2) {
    await prisma.healthBundle.create({
      data: {
        title: "Daily Wellness Essentials",
        description: "Vitamins and supplements for everyday health",
        emoji: "💪",
        gradient: "from-amber-50 to-orange-100",
        accentColor: "text-amber-700",
        productIds: JSON.stringify(wellnessProducts.map(p => p.id)),
        discountPct: 5,
        displayOrder: 2,
        isActive: true,
      },
    });
  }
  if (diabetesProducts.length >= 2) {
    await prisma.healthBundle.create({
      data: {
        title: "Diabetes Care Pack",
        description: "Daily essentials for managing blood sugar",
        emoji: "🩺",
        gradient: "from-emerald-50 to-teal-100",
        accentColor: "text-emerald-700",
        productIds: JSON.stringify(diabetesProducts.map(p => p.id)),
        discountPct: 5,
        displayOrder: 3,
        isActive: true,
      },
    });
  }
  console.log("  ✓ Created 3 health bundles");

  // ── 6. Final counts ──
  const finalCounts = {
    products: await prisma.product.count(),
    brands: await prisma.brand.count(),
    categories: await prisma.category.count(),
    healthBundles: await prisma.healthBundle.count(),
    deliveryZones: await prisma.deliveryZone.count(),
    paymentMethods: await prisma.paymentMethod.count(),
    vouchers: await prisma.voucher.count(),
  };
  console.log("\n📊 Final counts:");
  for (const [k, v] of Object.entries(finalCounts)) {
    console.log(`  ${k}: ${v}`);
  }

  console.log("\n✅ Catalog seed complete!");
  await prisma.$disconnect();
}

seed().catch((e) => {
  console.error("❌ Seed failed:", e.message);
  prisma.$disconnect();
  process.exit(1);
});
