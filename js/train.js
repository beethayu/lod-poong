// ลดพุง: ระบบฝึก (แยกจาก index.html) · โหลดก่อน init() ท้าย index.html
// ===================== ระบบฝึก =====================
// อุปกรณ์: none ตัวเปล่า (มีเสมอ) · db ดัมเบล · band ยางยืด · bar บาร์โหนประตู · bench ม้านั่ง · gym ยิม
const EQ = [['none', 'ตัวเปล่า', '🙌'], ['db', 'ดัมเบล', '🏋️'], ['band', 'ยางยืด', '🎗️'], ['bar', 'บาร์โหนประตู', '🚪'], ['bench', 'ม้านั่ง', '🪑'], ['ez', 'EZ bar', '〰️'], ['sand', 'แซนด์แบ็ก', '🎒'], ['gym', 'ยิม', '🏢']];
const GROUPS = [['chest', 'อก', '🫁'], ['shoulder', 'ไหล่', '🤷'], ['back', 'หลัง', '🧗'], ['arm', 'แขน', '💪'], ['leg', 'ขา/สะโพก', '🦵'], ['core', 'หน้าท้อง', '🎯']];
// u: r = นับครั้ง, s = วินาที · k = ไม่กระแทกเข่า · iso = ท่าเล็ก · next = ท่ายากขึ้น
const LIB = [
  { id: 'pu_wall', n: 'Wall Push-up', th: 'วิดพื้นกับผนัง', g: 'chest', eq: 'none', u: 'r', k: 1, next: 'pu_knee', how: 'ยืนห่างผนัง 1 ก้าว มือดันผนังระดับไหล่ งอศอกให้อกเข้าใกล้ผนัง แล้วดันกลับ' },
  { id: 'pu_knee', n: 'Knee Push-up', th: 'วิดพื้นเข่า', g: 'chest', eq: 'none', u: 'r', k: 1, next: 'pu', how: 'คุกเข่าบนเบาะ ลำตัวตรงจากเข่าถึงหัว ลดอกลงใกล้พื้น ดันขึ้น' },
  { id: 'pu', n: 'Push-up', th: 'วิดพื้น', g: 'chest', eq: 'none', u: 'r', k: 1, vol: 1, next: 'pu_decline', how: 'ตัวตรงเป็นแผ่นกระดาน มือกว้างกว่าไหล่เล็กน้อย ลดอกลงเกือบแตะพื้น ดันขึ้น' },
  { id: 'pu_decline', n: 'Decline Push-up', th: 'วิดพื้นยกเท้า', g: 'chest', eq: 'none', u: 'r', k: 1, how: 'วางเท้าบนเก้าอี้/ขั้นบันได ทำเหมือนวิดพื้นปกติ เน้นอกส่วนบน' },
  { id: 'db_press', n: 'Dumbbell Bench Press', th: 'ดัมเบลดันอก (นอน)', g: 'chest', eq: 'db', u: 'r', k: 1, how: 'นอนพื้นหรือม้านั่ง ถือดัมเบลข้างอก ดันขึ้นจนแขนเกือบตึง ลดลงช้า ๆ' },
  { id: 'db_fly', n: 'Dumbbell Fly', th: 'ดัมเบลฟลาย', g: 'chest', eq: 'db', u: 'r', k: 1, iso: 1, how: 'นอนหงาย แขนงอเล็กน้อย กางดัมเบลออกข้างลำตัวช้า ๆ แล้วโอบกลับ' },
  { id: 'band_press', n: 'Band Chest Press', th: 'ยางยืดดันอก', g: 'chest', eq: 'band', u: 'r', k: 1, how: 'คล้องยางหลังหลัง/เสา ดันมือไปข้างหน้าระดับอก ค้าง 1 วิ ผ่อนกลับช้า ๆ' },
  { id: 'gym_chest', n: 'Machine Chest Press', th: 'แมชชีนดันอก', g: 'chest', eq: 'gym', u: 'r', k: 1, how: 'ปรับเบาะให้ด้ามจับอยู่ระดับอก ดันออก ผ่อนกลับช้า ๆ' },
  { id: 'db_ohp', n: 'Seated Dumbbell Press', th: 'ดัมเบลดันเหนือหัว (นั่ง)', g: 'shoulder', eq: 'db', u: 'r', k: 1, how: 'นั่งหลังตรง ถือดัมเบลระดับหู ดันขึ้นเหนือหัว ลดลงช้า ๆ ไม่แอ่นหลัง' },
  { id: 'db_lat', n: 'Lateral Raise', th: 'ยกดัมเบลด้านข้าง', g: 'shoulder', eq: 'db', u: 'r', k: 1, iso: 1, how: 'ยืนตรง ยกดัมเบลออกข้างถึงระดับไหล่ ศอกงอนิด ลดลงช้า ๆ ใช้น้ำหนักเบา' },
  { id: 'band_pull', n: 'Band Pull-apart', th: 'ยางยืดดึงแยก', g: 'shoulder', eq: 'band', u: 'r', k: 1, iso: 1, how: 'จับยางระดับอก แขนตรง ดึงแยกออกจนยางแตะอก บีบสะบัก แล้วผ่อน' },
  { id: 'pike', n: 'Pike Push-up', th: 'วิดพื้นสะโพกสูง (ไพค์)', g: 'shoulder', eq: 'none', u: 'r', k: 1, how: 'ท่าตัว ∧ สะโพกสูง ลดหัวลงระหว่างมือ แล้วดันขึ้น' },
  { id: 'db_row', n: 'One-arm Dumbbell Row', th: 'ดัมเบลโรว์', g: 'back', eq: 'db', u: 'r', k: 1, how: 'มือหนึ่งเท้าเก้าอี้ หลังตรง ดึงดัมเบลขึ้นข้างเอว บีบสะบัก ลดลงช้า ๆ' },
  { id: 'band_row', n: 'Band Row', th: 'ยางยืดดึงเข้าหาตัว', g: 'back', eq: 'band', u: 'r', k: 1, how: 'นั่งเหยียดขา คล้องยางที่เท้า ดึงมือเข้าหาท้อง ศอกชิดลำตัว บีบสะบัก' },
  { id: 'table_row', n: 'Inverted Row (table)', th: 'โรว์ใต้โต๊ะ', g: 'back', eq: 'none', u: 'r', k: 1, how: 'นอนใต้โต๊ะแข็งแรง จับขอบ ดึงอกขึ้นหาโต๊ะ ตัวตรง ลดลงช้า ๆ' },
  { id: 'superman', n: 'Superman', th: 'ซูเปอร์แมน', g: 'back', eq: 'none', u: 'r', k: 1, how: 'นอนคว่ำ ยกแขนและขาขึ้นพร้อมกันเล็กน้อย ค้าง 2 วิ แล้ววางลง' },
  { id: 'hang', n: 'Dead Hang', th: 'ห้อยบาร์', g: 'back', eq: 'bar', u: 's', k: 1, next: 'neg_pull', how: 'จับบาร์ปล่อยตัวห้อย ไหล่ดึงลงเล็กน้อย หายใจปกติ' },
  { id: 'neg_pull', n: 'Negative Pull-up', th: 'ดึงข้อแบบลงช้า', g: 'back', eq: 'bar', u: 'r', k: 1, next: 'pullup', how: 'ยืนบนเก้าอี้ให้คางอยู่เหนือบาร์ แล้วค่อย ๆ ลดตัวลงช้า 3–5 วิ' },
  { id: 'pullup', n: 'Pull-up', th: 'ดึงข้อ', g: 'back', eq: 'bar', u: 'r', k: 1, how: 'ห้อยแขนตึง ดึงตัวขึ้นจนคางพ้นบาร์ ลดลงช้า ๆ' },
  { id: 'gym_lat', n: 'Lat Pulldown', th: 'แมชชีนดึงลง', g: 'back', eq: 'gym', u: 'r', k: 1, how: 'นั่งล็อกเข่า ดึงบาร์ลงหน้าอก อกยืด บีบสะบัก ผ่อนขึ้นช้า ๆ' },
  { id: 'db_curl', n: 'Dumbbell Curl', th: 'ดัมเบลเคิร์ล', g: 'arm', eq: 'db', u: 'r', k: 1, iso: 1, how: 'ยืนตรง ศอกชิดลำตัว ยกดัมเบลขึ้นหาไหล่ ลดลงช้า ๆ ไม่เหวี่ยง' },
  { id: 'hammer', n: 'Hammer Curl', th: 'ค้อนเคิร์ล', g: 'arm', eq: 'db', u: 'r', k: 1, iso: 1, how: 'เหมือนเคิร์ลแต่หันฝ่ามือเข้าหากัน (ถือแบบค้อน)' },
  { id: 'band_curl', n: 'Band Curl', th: 'ยางยืดเคิร์ล', g: 'arm', eq: 'band', u: 'r', k: 1, iso: 1, how: 'เหยียบยาง จับปลาย ยกมือขึ้นหาไหล่ ศอกนิ่ง ผ่อนลงช้า ๆ' },
  { id: 'dip_chair', n: 'Bench Dip', th: 'ดิปเก้าอี้', g: 'arm', eq: 'none', u: 'r', k: 1, how: 'มือจับขอบเก้าอี้ด้านหลัง เท้าบนพื้น งอศอกลดตัวลงเล็กน้อย ดันขึ้น (ไม่ลงลึกจนเจ็บไหล่)' },
  { id: 'db_tri', n: 'Overhead Triceps Extension', th: 'ดัมเบลเหยียดแขนหลังหัว', g: 'arm', eq: 'db', u: 'r', k: 1, iso: 1, how: 'ถือดัมเบลสองมือเหนือหัว งอศอกลดดัมเบลไปหลังหัว แล้วเหยียดขึ้น' },
  { id: 'glute_bridge', n: 'Glute Bridge', th: 'สะพานสะโพก', g: 'leg', eq: 'none', u: 'r', k: 1, how: 'นอนหงาย ชันเข่า ดันสะโพกขึ้นบีบก้น ค้าง 1 วิ แล้วลง' },
  { id: 'hip_thrust', n: 'Hip Thrust', th: 'ฮิปทรัสต์พิงม้านั่ง', g: 'leg', eq: 'bench', u: 'r', k: 1, how: 'หลังพิงขอบม้านั่ง ดันสะโพกขึ้นจนลำตัวขนานพื้น บีบก้น (วางดัมเบลบนสะโพกเพิ่มได้)' },
  { id: 'box_squat', n: 'Box Squat (chair)', th: 'นั่ง-ลุกเก้าอี้', g: 'leg', eq: 'none', u: 'r', k: 1, next: 'squat', how: 'ยืนหน้าเก้าอี้ ดันสะโพกไปหลังนั่งแตะเบา ๆ แล้วลุกขึ้น เข่าไม่เลยปลายเท้ามาก' },
  { id: 'squat', n: 'Bodyweight Squat', th: 'สควอทตัวเปล่า', g: 'leg', eq: 'none', u: 'r', next: 'db_goblet', how: 'เท้ากว้างเท่าไหล่ นั่งลงเหมือนนั่งเก้าอี้ หลังตรง ลุกขึ้นดันส้นเท้า' },
  { id: 'db_goblet', n: 'Goblet Squat', th: 'ก็อบเบล็ตสควอท', g: 'leg', eq: 'db', u: 'r', how: 'ถือดัมเบลแนบอก นั่งลงถึงระดับที่เข่าไม่เจ็บ แล้วลุกขึ้น' },
  { id: 'db_rdl', n: 'Dumbbell Romanian Deadlift', th: 'ดัมเบลโรมาเนียนเดดลิฟต์', g: 'leg', eq: 'db', u: 'r', k: 1, how: 'ยืนเข่างอนิด ดันสะโพกไปหลัง ดัมเบลไถลตามขา หลังตรง รู้สึกตึงหลังขา แล้วยืดขึ้น' },
  { id: 'side_leg', n: 'Side-lying Leg Raise', th: 'นอนตะแคงยกขา', g: 'leg', eq: 'none', u: 'r', k: 1, iso: 1, how: 'นอนตะแคง ขาบนเหยียดตรง ยกขึ้นช้า ๆ แล้วลง ทำครบแล้วสลับข้าง' },
  { id: 'calf', n: 'Calf Raise', th: 'เขย่งปลายเท้า', g: 'leg', eq: 'none', u: 'r', k: 1, iso: 1, how: 'ยืนจับผนัง เขย่งขึ้นสุด ค้าง 1 วิ ลดลงช้า ๆ' },
  { id: 'seated_calf', n: 'Seated / Bent-Knee Calf Raise', th: 'เขย่งปลายเท้างอเข่า (ช้า 3-3)', g: 'leg', eq: 'none', u: 'r', k: 1, iso: 1, how: 'นั่งเก้าอี้หรือยืนงอเข่าเล็กน้อย เขย่งปลายเท้าขึ้นช้า 3 วิ ลดลงช้า 3 วิ (เน้นกล้ามเนื้อ Soleus)' },
  { id: 'wall_sit', n: 'Wall Sit', th: 'นั่งพิงผนัง', g: 'leg', eq: 'none', u: 's', how: 'หลังพิงผนัง ย่อเข่าเท่าที่ไม่เจ็บ (ไม่ต้องถึง 90°) ค้างไว้' },
  { id: 'band_walk', n: 'Band Lateral Walk', th: 'ยางยืดเดินข้าง', g: 'leg', eq: 'band', u: 'r', k: 1, iso: 1, how: 'คล้องยางเหนือเข่า ย่อเล็กน้อย ก้าวเดินข้างทีละก้าว นับ 1 ก้าว = 1 ครั้ง' },
  { id: 'step_up', n: 'Step-up', th: 'ก้าวขึ้นม้านั่งต่ำ', g: 'leg', eq: 'bench', u: 'r', how: 'ก้าวขึ้นม้านั่ง/ขั้นบันไดต่ำ ดันส้นเท้าขึ้น ลงช้า ๆ สลับขา' },
  { id: 'gym_legpress', n: 'Leg Press', th: 'แมชชีนเลกเพรส', g: 'leg', eq: 'gym', u: 'r', k: 1, how: 'เท้ากว้างเท่าไหล่บนแผ่น ลดลงเท่าที่เข่าสบาย ดันออกไม่ล็อกเข่า' },
  { id: 'plank', n: 'Plank', th: 'แพลงก์', g: 'core', eq: 'none', u: 's', k: 1, how: 'ศอกและปลายเท้าแตะพื้น ตัวตรง เกร็งท้อง ไม่ให้สะโพกตก' },
  { id: 'side_plank', n: 'Side Plank', th: 'แพลงก์ตะแคง', g: 'core', eq: 'none', u: 's', k: 1, how: 'ตะแคง ศอกเดียวยันพื้น สะโพกยกขึ้นตัวตรง ค้าง แล้วสลับข้าง' },
  { id: 'dead_bug', n: 'Dead Bug', th: 'เดดบั๊ก', g: 'core', eq: 'none', u: 'r', k: 1, how: 'นอนหงาย แขนชี้ฟ้า เข่างอ 90° เหยียดแขน-ขาตรงข้ามลงช้า ๆ หลังแนบพื้น สลับข้าง' },
  { id: 'bird_dog', n: 'Bird Dog', th: 'เบิร์ดด็อก', g: 'core', eq: 'none', u: 'r', k: 1, how: 'คลานสี่ขา เหยียดแขนกับขาตรงข้ามให้ตรง ค้าง 2 วิ สลับข้าง' },
  { id: 'crunch', n: 'Crunch', th: 'ครันช์', g: 'core', eq: 'none', u: 'r', k: 1, iso: 1, how: 'นอนชันเข่า มือแตะขมับ ม้วนไหล่ขึ้นเล็กน้อยใช้ท้อง ไม่ดึงคอ' },
  { id: 'leg_raise', n: 'Lying Leg Raise', th: 'นอนยกขา', g: 'core', eq: 'none', u: 'r', k: 1, how: 'นอนหงาย มือใต้ก้น ยกขาตรงขึ้นช้า ๆ ลดลงไม่แตะพื้น' },
  { id: 'hang_knee', n: 'Hanging Knee Raise', th: 'ห้อยบาร์ยกเข่า', g: 'core', eq: 'bar', u: 'r', k: 1, how: 'ห้อยบาร์ ยกเข่าขึ้นหาอก ลดลงช้า ๆ ไม่แกว่ง' },
  { id: 'farmer', n: "Farmer's Walk", th: 'ถือดัมเบลเดิน (ฟาร์มเมอร์)', g: 'core', eq: 'db', u: 's', k: 1, how: 'ถือดัมเบลหนัก ๆ ข้างตัวทั้งสองมือ ยืดอก ไหล่ไม่ห่อ เดินช้า ๆ ก้าวสั้น' },
  { id: 'ez_curl', n: 'EZ Bar Curl', th: 'EZ bar เคิร์ล', g: 'arm', eq: 'ez', u: 'r', k: 1, iso: 1, how: 'จับช่วงหยัก ศอกชิดลำตัว ยกบาร์ขึ้นหาอก ลดลงช้า ๆ ไม่เหวี่ยงหลัง' },
  { id: 'ez_rev', n: 'EZ Bar Reverse Curl', th: 'EZ bar เคิร์ลคว่ำมือ', g: 'arm', eq: 'ez', u: 'r', k: 1, iso: 1, how: 'เหมือนเคิร์ลแต่คว่ำมือ เน้นปลายแขน ใช้น้ำหนักเบากว่า' },
  { id: 'ez_skull', n: 'EZ Bar Skull Crusher', th: 'EZ bar สกัลครัชเชอร์ (นอนพื้น)', g: 'arm', eq: 'ez', u: 'r', k: 1, iso: 1, how: 'นอนหงายบนพื้นหรือม้านั่ง แขนตั้งตรง งอศอกลดบาร์ลงข้างหน้าผาก ศอกไม่กาง แล้วเหยียดขึ้น' },
  { id: 'ez_row', n: 'EZ Bar Bent-over Row', th: 'EZ bar โรว์ก้มตัว', g: 'back', eq: 'ez', u: 'r', k: 1, how: 'งอเข่าเล็กน้อย ก้มตัว 45° หลังตรง ดึงบาร์เข้าหาท้อง บีบสะบัก ลดลงช้า ๆ' },
  { id: 'ez_rdl', n: 'EZ Bar Romanian Deadlift', th: 'EZ bar โรมาเนียนเดดลิฟต์', g: 'leg', eq: 'ez', u: 'r', k: 1, how: 'ยืนถือบาร์ เข่างอนิด ดันก้นไปข้างหลัง บาร์ไถลลงตามขา หลังตรง รู้สึกตึงหลังขาแล้วยืนขึ้น' },
  { id: 'ez_press', n: 'EZ Bar Overhead Press', th: 'EZ bar ดันไหล่ (ยืน)', g: 'shoulder', eq: 'ez', u: 'r', k: 1, how: 'ถือบาร์ระดับอก เกร็งท้อง ดันขึ้นเหนือหัว ไม่แอ่นหลัง ลดลงช้า ๆ' },
  { id: 'sand_carry', n: 'Sandbag Bear-hug Carry', th: 'กอดแซนด์แบ็กเดิน', g: 'core', eq: 'sand', u: 's', k: 1, how: 'ยกแซนด์แบ็กกอดแนบอก หลังตรง เกร็งท้อง เดินช้า ๆ หายใจปกติ' },
  { id: 'sand_shoulder', n: 'Sandbag Shoulder Carry', th: 'แบกแซนด์แบ็กบนบ่าเดิน', g: 'core', eq: 'sand', u: 's', k: 1, how: 'พาดแซนด์แบ็กบนบ่าข้างเดียว ลำตัวตั้งตรงไม่เอียง เดินครบเวลาแล้วสลับบ่า' },
  { id: 'sand_squat', n: 'Sandbag Bear-hug Squat', th: 'กอดแซนด์แบ็กสควอท', g: 'leg', eq: 'sand', u: 'r', how: 'กอดแซนด์แบ็กแนบอก นั่งลงถึงระดับที่เข่าไม่เจ็บ แล้วลุกขึ้น' },
  { id: 'sand_row', n: 'Sandbag Row', th: 'แซนด์แบ็กโรว์', g: 'back', eq: 'sand', u: 'r', k: 1, how: 'ก้มตัว 45° หลังตรง จับหูแซนด์แบ็ก ดึงเข้าหาท้อง ลดลงช้า ๆ' },
  { id: 'sand_box_squat', n: 'Sandbag Box Squat', th: 'กอดแซนด์แบ็กนั่ง-ลุกม้านั่ง', g: 'leg', eq: 'sand', u: 'r', k: 1, how: 'กอดแซนด์แบ็กแนบอก ยืนหน้าม้านั่ง ดันก้นไปหลังแล้วนั่งลงช้า ๆ แตะม้านั่งเบา ๆ แล้วลุกขึ้น หลังตรง' },
  { id: 'suitcase', n: 'Dumbbell Suitcase Carry', th: 'ถือดัมเบลข้างเดียวเดิน', g: 'core', eq: 'db', u: 's', k: 1, how: 'ถือดัมเบลหนักข้างเดียว ยืนตัวตรงไม่เอียง เกร็งท้อง เดินช้า ๆ ครบเวลาแล้วสลับข้าง' },
  { id: 'sand_rlunge', n: 'Sandbag Reverse Lunge', th: 'แซนด์แบ็กลันจ์ถอยหลัง', g: 'leg', eq: 'sand', u: 'r', next: 'sand_wlunge', how: 'แบกแซนด์แบ็กบนบ่าหรือหลังคอ ก้าวถอยหลังแล้วย่อเข่าหลังลงใกล้พื้น ดันกลับยืน นับครั้งต่อข้าง · ถอยหลังถนอมเข่ากว่าก้าวหน้า' },
  { id: 'sand_wlunge', n: 'Sandbag Walking Lunge', th: 'แซนด์แบ็กลันจ์เดิน', g: 'leg', eq: 'sand', u: 'r', how: 'แบกแซนด์แบ็กบนบ่า/หลังคอ โน้มตัวหน้าเล็กน้อย ก้าวยาวย่อเข่าหลังลงใกล้พื้น แล้วก้าวต่อ เท้าห่างกันพอดีสะโพก (ไม่เดินบนเส้นเดียว) นับก้าวรวม · เจ็บเข่าให้ใช้ลันจ์ถอยหลังแทน' },
  { id: 'sand_drag', n: 'Sandbag Ground-to-Chest', th: 'ยกแซนด์แบ็กขึ้นอกจากพื้น', g: 'leg', eq: 'sand', u: 'r', k: 1, how: 'ย่อสะโพก หลังตรง กอดแซนด์แบ็กที่พื้นยกขึ้นแนบอก ยืนตรง แล้ววางลงช้า ๆ' }
];
// ===== รูปท่าการ์ตูน (วาดเองด้วย SVG ไม่ติดลิขสิทธิ์) — ไอคอนในรายการ + ท่าเริ่ม/จบในวิธีทำ =====
// รูปท่าฝึกแบบ flat (คนเสื้อกล้าม กางเกงดำ มองด้านข้าง หันขวา) วาดด้วย SVG
// ท่า = { hip:[x,y], t:องศาเอนลำตัว (0 ตั้ง, 90 นอนหัวไปขวา), feet, hands, kd/ed: ทิศเข่า/ศอก, face: 1 หน้าตามปกติ / -1 นอนหงาย, tip: เขย่ง }
const FL = { torso: 28, neck: 3, head: 7.4, ua: 14.5, fa: 13.5, th: 20, sh: 19.5 };
const FC = { skin: '#F2C7A5', skin2: '#DDA584', shirt: '#D9452B', shirt2: '#B93A24', shorts: '#26292C', hair: '#2B211C', shoe: '#1E2124', db: '#3A3F44', db2: '#6B7277', sand: '#9C8A5A', sand2: '#7D6E45', prop: '#C9CFD1', prop2: '#AEB5B8' };
const lp = (a, b, k) => a + (b - a) * k, lpP = (a, b, k) => [lp(a[0], b[0], k), lp(a[1], b[1], k)];
function ik2(a, c, l1, l2, dir) {
  const dx = c[0] - a[0], dy = c[1] - a[1], d = Math.hypot(dx, dy), dd = Math.min(Math.max(d, 1), l1 + l2 - 0.01), ang = Math.atan2(dy, dx);
  const cos = Math.max(-1, Math.min(1, (l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd))), off = Math.acos(cos) * dir;
  const b = [a[0] + l1 * Math.cos(ang + off), a[1] + l1 * Math.sin(ang + off)];
  const e = d > l1 + l2 ? [a[0] + (l1 + l2) * Math.cos(ang), a[1] + (l1 + l2) * Math.sin(ang)] : c;
  return [b, e];
}
function flPose(ex, k) {
  const A = ex.a, B = ex.b, e = (1 - Math.cos(k * Math.PI)) / 2;
  const P = { hip: lpP(A.hip, B.hip, e), t: lp(A.t, B.t, e), feet: [0, 1].map(i => lpP(A.feet[i], B.feet[i], e)), hands: [0, 1].map(i => lpP(A.hands[i], B.hands[i], e)),
    kd: ex.kd || [1, 1], ed: ex.ed || [-1, -1], face: ex.face || 1, tip: lp(A.tip || 0, B.tip || 0, e) };
  const r = P.t * Math.PI / 180, up = [Math.sin(r), -Math.cos(r)];
  P.up = up; P.fwd = [Math.cos(r) * P.face, Math.sin(r) * P.face];
  P.sho = [P.hip[0] + up[0] * FL.torso, P.hip[1] + up[1] * FL.torso];
  P.head = [P.sho[0] + up[0] * (FL.neck + FL.head), P.sho[1] + up[1] * (FL.neck + FL.head)];
  P.legs = P.feet.map((f, i) => ik2(P.hip, f, FL.th, FL.sh, -P.kd[i]));
  P.arms = P.hands.map((h, i) => ik2(P.sho, h, FL.ua, FL.fa, P.ed[i]));
  return P;
}
const f1 = n => n.toFixed(1);
const ln = (p, q, w, c) => `<line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
const ci = (p, r, c) => `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${r}" fill="${c}"/>`;
function flLeg(P, i, far) {
  const [kn, ft] = P.legs[i], sk = far ? FC.skin2 : FC.skin;
  const mid = lpP(P.hip, kn, 0.62);
  let s = ln(kn, ft, 7.6, sk) + ln(P.hip, kn, 10.4, sk) + ln(P.hip, mid, 12.2, FC.shorts);
  // รองเท้า: ตั้งฉากกับหน้าแข้ง ไปทางหน้า (+ เขย่งปลายเท้า)
  const v = [ft[0] - kn[0], ft[1] - kn[1]], L = Math.hypot(...v) || 1;
  let d = [v[1] / L, -v[0] / L]; if (P.tip) { const a = P.tip * 0.7; d = [d[0] * Math.cos(a) - d[1] * Math.sin(a), d[0] * Math.sin(a) + d[1] * Math.cos(a)]; }
  s += ln([ft[0] - d[0] * 1.2, ft[1] - d[1] * 1.2], [ft[0] + d[0] * 5, ft[1] + d[1] * 5], 4.6, FC.shoe);
  return s;
}
function flArm(P, i, far) {
  const [el, hd] = P.arms[i], sk = far ? FC.skin2 : FC.skin;
  return ln(P.sho, el, 7.6, sk) + ln(el, hd, 6.2, sk) + ci(hd, 3.1, sk);
}
function flHold(ex, P, i, far) {
  const h = (P.arms[i] || P.arms[0])[1], hd = ex.hold || '';
  const disc = (p, r, c1, c2) => ci(p, r, c1) + ci(p, r * 0.38, c2);
  if (hd === 'db' || (hd === 'db1' && i === 0)) return disc(h, 5.2, far ? FC.db2 : FC.db, far ? '#8A9095' : FC.db2);
  if (hd === 'dbv' && i === 0) { const c = lpP(P.arms[0][1], P.arms[1][1], 0.5); return `<rect x="${f1(c[0] - 2.2)}" y="${f1(c[1] - 9)}" width="4.4" height="18" rx="1.5" fill="${FC.db}"/><rect x="${f1(c[0] - 5)}" y="${f1(c[1] - 10)}" width="10" height="5" rx="2" fill="${FC.db}"/><rect x="${f1(c[0] - 5)}" y="${f1(c[1] + 5)}" width="10" height="5" rx="2" fill="${FC.db}"/>`; }
  if (hd === 'ez' && i === 0) return disc(h, 7, FC.db, FC.db2) + ci(h, 1.2, '#C7CCCF');
  if (hd === 'cable' && i === 0) return ln([h[0], -40], h, 1.4, '#7D868A') + `<rect x="${f1(h[0] - 7)}" y="${f1(h[1] - 1.6)}" width="14" height="3.2" rx="1.6" fill="${FC.db}"/>`;
  if (hd === 'handle' && i === 0) return `<rect x="${f1(h[0] - 1.8)}" y="${f1(h[1] - 5)}" width="3.6" height="10" rx="1.8" fill="${FC.db}"/>`;
  if ((hd === 'band' || hd === 'bandf') && i === 0) { const an = hd === 'bandf' ? P.legs[0][1] : ex.anchor; if (!an) return ln(h, P.arms[1][1], 2.4, '#3FA36B'); return ln(an, h, 1.8, '#3FA36B') + ln(an, P.arms[1][1], 1.6, '#62B887'); }
  if (hd === 'kneeband' && i === 0) { const k0 = P.legs[0][0], k1 = P.legs[1][0]; return ln([k0[0], k0[1] + 3], [k1[0], k1[1] + 3], 3.2, '#3FA36B'); }
  const bag = (c, w, ht) => `<rect x="${f1(c[0] - w / 2)}" y="${f1(c[1] - ht / 2)}" width="${w}" height="${ht}" rx="${ht / 2.4}" fill="${FC.sand}"/><line x1="${f1(c[0] - w / 4)}" y1="${f1(c[1] - ht / 2 + 1)}" x2="${f1(c[0] - w / 4)}" y2="${f1(c[1] + ht / 2 - 1)}" stroke="${FC.sand2}" stroke-width="1.6"/><line x1="${f1(c[0] + w / 4)}" y1="${f1(c[1] - ht / 2 + 1)}" x2="${f1(c[0] + w / 4)}" y2="${f1(c[1] + ht / 2 - 1)}" stroke="${FC.sand2}" stroke-width="1.6"/>`;
  if (hd === 'sand' && i === 0) return bag(lpP(P.arms[0][1], P.arms[1][1], 0.5), 20, 13);
  if (hd === 'sandsh' && i === 9) return bag([P.sho[0] + P.up[0] * 3 - 2, P.sho[1] + P.up[1] * 3], 24, 11);
  return '';
}
function flProp(pr) {
  const [k, x, y, w] = pr;
  if (k === 'bench') return `<rect x="${x + 3}" y="${y}" width="3" height="${92 - y}" fill="${FC.prop2}"/><rect x="${x + w - 6}" y="${y}" width="3" height="${92 - y}" fill="${FC.prop2}"/><rect x="${x}" y="${y - 2}" width="${w}" height="5" rx="2.5" fill="${FC.prop}"/>`;
  if (k === 'chair') return `<rect x="${x}" y="${y - 24}" width="3.5" height="${92 - y + 24}" rx="1.5" fill="${FC.prop2}"/><rect x="${x + w - 4}" y="${y}" width="3" height="${92 - y}" fill="${FC.prop2}"/><rect x="${x}" y="${y - 2}" width="${w}" height="4.5" rx="2" fill="${FC.prop}"/>`;
  if (k === 'mat') return `<rect x="${x}" y="${y}" width="${w}" height="3" rx="1.5" fill="#B7C9C2"/>`;
  if (k === 'wall') return `<rect x="${x}" y="-20" width="${w || 6}" height="${112}" fill="${FC.prop}"/>`;
  if (k === 'box') return `<rect x="${x}" y="${y}" width="${w}" height="${92 - y}" rx="2" fill="${FC.prop}"/><rect x="${x}" y="${y}" width="${w}" height="3" rx="1.5" fill="${FC.prop2}"/>`;
  if (k === 'table') return `<rect x="${x + 2}" y="${y}" width="3" height="${92 - y}" fill="${FC.prop2}"/><rect x="${x + w - 5}" y="${y}" width="3" height="${92 - y}" fill="${FC.prop2}"/><rect x="${x}" y="${y - 3}" width="${w}" height="5" rx="2" fill="#B58B60"/>`;
  if (k === 'bar') return `<rect x="${x - 16}" y="${y - 30}" width="4" height="${122 - y}" fill="${FC.prop}"/><rect x="${x + 12}" y="${y - 30}" width="4" height="${122 - y}" fill="${FC.prop}"/>` + `<rect x="${x - 16}" y="${y - 30}" width="32" height="4" fill="${FC.prop}"/>` + ci([x, y], 2.6, FC.db);
  if (k === 'plate') return `<rect x="${x}" y="${y}" width="5" height="${w}" rx="2" fill="${FC.prop2}"/>`;
  return '';
}
// opt: {size, bg, fit}
function flatSvg(ex, k, opt) {
  opt = opt || {};
  const P = flPose(ex, k);
  let s = '';
  // เงาพื้น
  const xs = [P.hip[0], P.sho[0], P.head[0], ...P.feet.map(f => f[0]), ...P.hands.map(h => h[0])];
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  s += `<ellipse cx="${f1((x0 + x1) / 2)}" cy="93" rx="${f1((x1 - x0) / 2 + 8)}" ry="2.6" fill="rgba(0,0,0,.10)"/>`;
  (ex.props || []).forEach(pr => s += flProp(pr));
  // ฝั่งไกล
  s += flLeg(P, 1, 1) + flArm(P, 1, 1) + flHold(ex, P, 1, 1);
  // ลำตัว: เสื้อกล้าม + กางเกง
  s += ln(lpP(P.hip, P.sho, 0.12), P.sho, 16.5, FC.shirt);
  s += ci(P.hip, 8, FC.shorts);
  // คอ + หัว (ผมด้านหลังบน)
  s += ln(P.sho, [P.sho[0] + P.up[0] * (FL.neck + 3), P.sho[1] + P.up[1] * (FL.neck + 3)], 6, FC.skin);
  const hb = [P.head[0] - P.fwd[0] * 1.3 + P.up[0] * 0.9, P.head[1] - P.fwd[1] * 1.3 + P.up[1] * 0.9];
  s += ci(P.head, FL.head, FC.skin) + ci(hb, FL.head - 0.6, FC.hair);
  s += ci([P.head[0] + P.fwd[0] * 1.6 - P.up[0] * 1.2, P.head[1] + P.fwd[1] * 1.6 - P.up[1] * 1.2], FL.head - 1.6, FC.skin);
  s += ci([P.head[0] - P.fwd[0] * 0.4 - P.up[0] * 0.6, P.head[1] - P.fwd[1] * 0.4 - P.up[1] * 0.6], 1.6, FC.skin2);
  // ฝั่งใกล้
  s += flLeg(P, 0, 0) + (ex.hold === 'sandsh' ? flHold(ex, P, 9, 0) : '') + flArm(P, 0, 0) + flHold(ex, P, 0, 0);
  let vb = '0 0 100 100';
  if (opt.fit) {
    const pts = [];
    [0, 0.5, 1].forEach(kk => { const Q = flPose(ex, kk); pts.push(Q.hip, Q.sho, ...Q.legs.flat(), ...Q.arms.flat(), [Q.head[0] - 8, Q.head[1] - 8], [Q.head[0] + 8, Q.head[1] + 8]); });
    (ex.props || []).forEach(pr => { if (pr[0] === 'wall') pts.push([pr[1], 60], [pr[1] + 6, 60]); else if (pr[0] === 'bar') pts.push([pr[1], pr[2] - 4]); else if (pr[0] !== 'mat') pts.push([pr[1], pr[2] - (pr[0] === 'chair' ? 24 : 2)], [pr[1] + (pr[0] === 'plate' ? 5 : pr[3]), 92]); });
    const X0 = Math.min(...pts.map(p => p[0])) - 6, X1 = Math.max(...pts.map(p => p[0])) + 6, Y0 = Math.min(...pts.map(p => p[1])) - 6, Y1 = 96;
    const w = Math.max(X1 - X0, Y1 - Y0), cx = (X0 + X1) / 2;
    vb = `${f1(cx - w / 2)} ${f1(Y1 - w)} ${f1(w)} ${f1(w)}`;
  }
  return `<svg viewBox="${vb}" ${opt.size ? `width="${opt.size}" height="${opt.size}"` : ''} xmlns="http://www.w3.org/2000/svg">${opt.bg ? `<rect x="-200" y="-200" width="500" height="500" fill="${opt.bg}"/>` : ''}${s}</svg>`;
}
const SF = [[52, 91], [50, 91]];
const FLAT = {
  pu_wall: { icon: 1, props: [['wall', 84, 0, 6]],
    a: { hip: [42, 52], t: 34, feet: [[30, 91], [28, 91]], hands: [[83, 27], [82, 27]] },
    b: { hip: [44, 53], t: 44, feet: [[30, 91], [28, 91]], hands: [[83, 27], [82, 27]] } },
  pu_knee: { icon: 0, kd: [-1, -1],
    a: { hip: [44, 72], t: 72, feet: [[16, 76], [18, 76]], hands: [[73, 91], [71, 91]] },
    b: { hip: [44, 79], t: 82, feet: [[16, 76], [18, 76]], hands: [[73, 91], [71, 91]] } },
  pu: { icon: 0,
    a: { hip: [44, 69], t: 70, feet: [[6, 90], [8, 90]], hands: [[73, 91], [71, 91]] },
    b: { hip: [44, 79], t: 81, feet: [[6, 90], [8, 90]], hands: [[73, 91], [71, 91]] } },
  pu_decline: { icon: 0, props: [['box', 2, 72, 20]],
    a: { hip: [40, 64], t: 98, feet: [[10, 70], [12, 70]], hands: [[72, 91], [70, 91]] },
    b: { hip: [40, 69], t: 104, feet: [[10, 70], [12, 70]], hands: [[72, 91], [70, 91]] } },
  db_press: { icon: 1, hold: 'db', face: -1, props: [['bench', 18, 72, 52]], kd: [-1, -1], ed: [1, 1],
    a: { hip: [28, 65], t: 90, feet: [[12, 91], [14, 91]], hands: [[60, 54], [58, 54]] },
    b: { hip: [28, 65], t: 90, feet: [[12, 91], [14, 91]], hands: [[58, 37], [56, 37]] } },
  db_fly: { icon: 0, hold: 'db', face: -1, props: [['bench', 18, 72, 52]], kd: [-1, -1], ed: [1, 1],
    a: { hip: [28, 65], t: 90, feet: [[12, 91], [14, 91]], hands: [[64, 70], [62, 70]] },
    b: { hip: [28, 65], t: 90, feet: [[12, 91], [14, 91]], hands: [[58, 38], [56, 38]] } },
  band_press: { icon: 1, hold: 'band', anchor: [6, 30], props: [['wall', 0, 0, 6]],
    a: { hip: [48, 52], t: 4, feet: [[60, 91], [42, 91]], hands: [[62, 30], [60, 30]] },
    b: { hip: [48, 52], t: 4, feet: [[60, 91], [42, 91]], hands: [[78, 26], [76, 26]] } },
  gym_chest: { icon: 1, hold: 'handle', props: [['chair', 26, 70, 22]],
    a: { hip: [36, 66], t: -4, feet: [[60, 91], [58, 91]], hands: [[56, 40], [54, 40]] },
    b: { hip: [36, 66], t: -4, feet: [[60, 91], [58, 91]], hands: [[72, 38], [70, 38]] } },
  db_ohp: { icon: 1, hold: 'db', props: [['chair', 28, 72, 24]],
    a: { hip: [40, 68], t: 0, feet: [[60, 91], [58, 91]], hands: [[46, 32], [44, 32]] },
    b: { hip: [40, 68], t: 0, feet: [[60, 91], [58, 91]], hands: [[44, 13], [42, 13]] } },
  db_lat: { icon: 1, hold: 'db',
    a: { hip: [50, 52], t: 0, feet: SF, hands: [[55, 51], [53, 51]] },
    b: { hip: [50, 52], t: 0, feet: SF, hands: [[74, 30], [72, 30]] } },
  band_pull: { icon: 0, hold: 'band', anchor: null,
    a: { hip: [50, 52], t: 0, feet: SF, hands: [[77, 26], [75, 26]] },
    b: { hip: [50, 52], t: 0, feet: SF, hands: [[60, 27], [58, 27]] } },
  pike: { icon: 0,
    a: { hip: [40, 56], t: 135, feet: [[20, 91], [22, 91]], hands: [[73, 91], [71, 91]] },
    b: { hip: [42, 54], t: 150, feet: [[20, 91], [22, 91]], hands: [[73, 91], [71, 91]] } },
  db_row: { icon: 1, hold: 'db1', props: [['bench', 66, 70, 30]], ed: [1, -1],
    a: { hip: [38, 55], t: 74, feet: [[30, 91], [46, 91]], hands: [[66, 76], [84, 68]] },
    b: { hip: [38, 55], t: 74, feet: [[30, 91], [46, 91]], hands: [[50, 50], [84, 68]] } },
  band_row: { icon: 1, hold: 'bandf', ed: [1, 1], props: [['mat', 10, 92, 80]],
    a: { hip: [32, 86], t: -4, feet: [[71, 90], [69, 90]], hands: [[60, 68], [58, 68]] },
    b: { hip: [32, 86], t: -10, feet: [[71, 90], [69, 90]], hands: [[38, 66], [36, 66]] } },
  table_row: { icon: 1, face: -1, props: [['table', 56, 46, 40]], ed: [-1, -1],
    a: { hip: [30, 84], t: 65, feet: [[6, 90], [8, 90]], hands: [[64, 45], [62, 45]] },
    b: { hip: [38, 68], t: 60, feet: [[8, 90], [10, 90]], hands: [[64, 45], [62, 45]] } },
  superman: { icon: 1, props: [['mat', 0, 92, 100]],
    a: { hip: [42, 86], t: 90, feet: [[4, 89], [6, 89]], hands: [[96, 88], [94, 88]] },
    b: { hip: [42, 86], t: 80, feet: [[5, 78], [7, 78]], hands: [[95, 72], [93, 72]] } },
  hang: { icon: 0, props: [['bar', 50, 8]], kd: [1, 1],
    a: { hip: [50, 64], t: 0, feet: [[42, 88], [40, 88]], hands: [[51, 8], [49, 8]] },
    b: { hip: [50, 63], t: 0, feet: [[42, 87], [40, 87]], hands: [[51, 8], [49, 8]] } },
  neg_pull: { icon: 0, props: [['bar', 50, 8]], ed: [1, 1],
    a: { hip: [50, 44], t: 0, feet: [[40, 68], [38, 68]], hands: [[51, 8], [49, 8]] },
    b: { hip: [50, 64], t: 0, feet: [[42, 88], [40, 88]], hands: [[51, 8], [49, 8]] } },
  pullup: { icon: 1, props: [['bar', 50, 8]], ed: [1, 1],
    a: { hip: [50, 64], t: 0, feet: [[42, 88], [40, 88]], hands: [[51, 8], [49, 8]] },
    b: { hip: [50, 44], t: 0, feet: [[40, 68], [38, 68]], hands: [[51, 8], [49, 8]] } },
  gym_lat: { icon: 1, hold: 'cable', props: [['chair', 26, 72, 24]], ed: [1, 1],
    a: { hip: [38, 68], t: -6, feet: [[60, 91], [58, 91]], hands: [[42, 12], [40, 12]] },
    b: { hip: [38, 68], t: -10, feet: [[60, 91], [58, 91]], hands: [[46, 44], [44, 44]] } },
  db_curl: { icon: 1, hold: 'db', ed: [1, 1],
    a: { hip: [50, 52], t: 0, feet: SF, hands: [[56, 51], [54, 51]] },
    b: { hip: [50, 52], t: 0, feet: SF, hands: [[59, 26], [57, 26]] } },
  hammer: { icon: 1, hold: 'db', ed: [1, 1],
    a: { hip: [50, 52], t: 0, feet: SF, hands: [[56, 51], [54, 51]] },
    b: { hip: [50, 52], t: 0, feet: SF, hands: [[59, 26], [57, 26]] } },
  band_curl: { icon: 1, hold: 'bandf', ed: [1, 1],
    a: { hip: [50, 52], t: 0, feet: SF, hands: [[56, 51], [54, 51]] },
    b: { hip: [50, 52], t: 0, feet: SF, hands: [[59, 26], [57, 26]] } },
  dip_chair: { icon: 1, props: [['bench', 14, 62, 26]], ed: [1, 1],
    a: { hip: [46, 62], t: -8, feet: [[72, 91], [70, 91]], hands: [[36, 60], [34, 60]] },
    b: { hip: [46, 75], t: -8, feet: [[72, 91], [70, 91]], hands: [[36, 60], [34, 60]] } },
  db_tri: { icon: 1, hold: 'dbv', ed: [1, 1],
    a: { hip: [50, 52], t: 0, feet: SF, hands: [[42, 14], [41, 14]] },
    b: { hip: [50, 52], t: 0, feet: SF, hands: [[52, -3], [51, -3]] } },
  glute_bridge: { icon: 1, face: -1, kd: [-1, -1], props: [['mat', 10, 92, 80]],
    a: { hip: [42, 87], t: 90, feet: [[28, 91], [26, 91]], hands: [[52, 90], [50, 90]] },
    b: { hip: [46, 73], t: 120, feet: [[28, 91], [26, 91]], hands: [[52, 90], [50, 90]] } },
  hip_thrust: { icon: 1, face: -1, kd: [-1, -1], props: [['bench', 62, 66, 34]],
    a: { hip: [44, 82], t: 45, feet: [[28, 91], [26, 91]], hands: [[52, 70], [50, 70]] },
    b: { hip: [42, 62], t: 90, feet: [[28, 91], [26, 91]], hands: [[50, 60], [48, 60]] } },
  box_squat: { icon: 1, props: [['chair', 20, 76, 20]],
    a: { hip: [48, 51], t: 0, feet: [[55, 91], [53, 91]], hands: [[75, 26], [73, 26]] },
    b: { hip: [34, 70], t: 32, feet: [[55, 91], [53, 91]], hands: [[76, 42], [74, 42]] } },
  squat: { icon: 1,
    a: { hip: [48, 51], t: 0, feet: [[55, 91], [53, 91]], hands: [[75, 26], [73, 26]] },
    b: { hip: [34, 70], t: 34, feet: [[55, 91], [53, 91]], hands: [[76, 42], [74, 42]] } },
  db_goblet: { icon: 1, hold: 'dbv', ed: [-1, -1],
    a: { hip: [48, 51], t: 0, feet: [[55, 91], [53, 91]], hands: [[57, 34], [56, 34]] },
    b: { hip: [34, 70], t: 32, feet: [[55, 91], [53, 91]], hands: [[56, 54], [55, 54]] } },
  db_rdl: { icon: 1, hold: 'db',
    a: { hip: [48, 52], t: 0, feet: SF, hands: [[52, 52], [50, 52]] },
    b: { hip: [40, 53], t: 75, feet: SF, hands: [[67, 74], [65, 74]] } },
  side_leg: { icon: 1, face: -1, kd: [1, 1], props: [['mat', 0, 92, 100]],
    a: { hip: [40, 86], t: 88, feet: [[2, 88], [3, 89]], hands: [[60, 89], [77, 78]] },
    b: { hip: [40, 86], t: 88, feet: [[8, 66], [3, 89]], hands: [[60, 89], [77, 78]] } },
  calf: { icon: 1,
    a: { hip: [50, 52], t: 0, feet: [[52, 91], [50, 91]], hands: [[54, 80], [52, 80]] },
    b: { hip: [50, 47], t: 0, feet: [[52, 87], [50, 87]], hands: [[54, 75], [52, 75]], tip: 1 } },
  seated_calf: { icon: 1, props: [['box', 26, 68, 22]],
    a: { hip: [38, 66], t: 0, feet: [[60, 91], [58, 91]], hands: [[54, 65], [52, 65]] },
    b: { hip: [38, 66], t: 0, feet: [[60, 86], [58, 86]], hands: [[54, 61], [52, 61]], tip: 1 } },
  wall_sit: { icon: 0, props: [['wall', 14, 0, 6]],
    a: { hip: [29, 66], t: 0, feet: [[52, 91], [50, 91]], hands: [[46, 64], [44, 64]] },
    b: { hip: [29, 65], t: 0, feet: [[52, 91], [50, 91]], hands: [[46, 63], [44, 63]] } },
  band_walk: { icon: 0, hold: 'kneeband',
    a: { hip: [46, 58], t: 18, feet: [[55, 91], [49, 91]], hands: [[62, 50], [60, 50]] },
    b: { hip: [46, 58], t: 18, feet: [[51, 91], [53, 91]], hands: [[62, 50], [60, 50]] } },
  step_up: { icon: 1, hold: 'db', props: [['box', 54, 72, 30]],
    a: { hip: [46, 54], t: 6, feet: [[62, 71], [42, 91]], hands: [[50, 54], [48, 54]] },
    b: { hip: [62, 34], t: 0, feet: [[64, 71], [52, 60]], hands: [[64, 34], [62, 34]] } },
  gym_legpress: { icon: 1, props: [['bench', 10, 80, 40]], kd: [1, 1],
    a: { hip: [36, 74], t: -55, feet: [[58, 52], [56, 52]], hands: [[42, 78], [40, 78]] },
    b: { hip: [36, 74], t: -55, feet: [[70, 44], [68, 44]], hands: [[42, 78], [40, 78]] } },
  plank: { icon: 0, props: [['mat', 0, 92, 100]], ed: [1, 1],
    a: { hip: [42, 78], t: 78, feet: [[6, 90], [8, 90]], hands: [[84, 89], [82, 89]] },
    b: { hip: [42, 77], t: 78, feet: [[6, 90], [8, 90]], hands: [[84, 89], [82, 89]] } },
  side_plank: { icon: 0, props: [['mat', 0, 92, 100]], ed: [1, -1],
    a: { hip: [44, 78], t: 74, feet: [[6, 90], [8, 89]], hands: [[84, 89], [70, 40]] },
    b: { hip: [44, 72], t: 72, feet: [[6, 90], [8, 89]], hands: [[84, 89], [68, 36]] } },
  dead_bug: { icon: 1, face: -1, props: [['mat', 8, 92, 86]], kd: [-1, -1], ed: [1, 1],
    a: { hip: [40, 85], t: 90, feet: [[22, 66], [24, 66]], hands: [[68, 58], [66, 58]] },
    b: { hip: [40, 85], t: 90, feet: [[4, 85], [24, 66]], hands: [[94, 82], [66, 58]] } },
  bird_dog: { icon: 1, kd: [-1, -1], props: [['mat', 0, 92, 100]],
    a: { hip: [40, 62], t: 90, feet: [[20, 88], [22, 88]], hands: [[68, 91], [66, 91]] },
    b: { hip: [40, 62], t: 90, feet: [[20, 88], [2, 60]], hands: [[96, 60], [66, 91]] } },
  crunch: { icon: 1, face: -1, kd: [-1, -1], props: [['mat', 10, 92, 80]], ed: [1, 1],
    a: { hip: [40, 87], t: 90, feet: [[24, 91], [22, 91]], hands: [[74, 81], [72, 81]] },
    b: { hip: [40, 87], t: 68, feet: [[24, 91], [22, 91]], hands: [[70, 68], [68, 68]] } },
  leg_raise: { icon: 1, face: -1, props: [['mat', 0, 92, 100]],
    a: { hip: [40, 87], t: 90, feet: [[3, 86], [5, 86]], hands: [[56, 90], [54, 90]] },
    b: { hip: [40, 87], t: 90, feet: [[38, 48], [36, 48]], hands: [[56, 90], [54, 90]] } },
  hang_knee: { icon: 1, props: [['bar', 50, 8]], kd: [1, 1],
    a: { hip: [50, 64], t: 0, feet: [[42, 88], [40, 88]], hands: [[51, 8], [49, 8]] },
    b: { hip: [50, 62], t: -4, feet: [[62, 68], [60, 68]], hands: [[51, 8], [49, 8]] } },
  farmer: { icon: 0, hold: 'db',
    a: { hip: [50, 52], t: 0, feet: [[60, 91], [40, 90]], hands: [[52, 81], [48, 81]] },
    b: { hip: [50, 52], t: 0, feet: [[40, 90], [60, 91]], hands: [[52, 81], [48, 81]] } },
  ez_curl: { icon: 1, hold: 'ez', ed: [1, 1],
    a: { hip: [50, 52], t: 0, feet: SF, hands: [[56, 51], [54, 51]] },
    b: { hip: [50, 52], t: 0, feet: SF, hands: [[59, 26], [57, 26]] } },
  ez_rev: { icon: 1, hold: 'ez', ed: [1, 1],
    a: { hip: [50, 52], t: 0, feet: SF, hands: [[56, 51], [54, 51]] },
    b: { hip: [50, 52], t: 0, feet: SF, hands: [[59, 26], [57, 26]] } },
  ez_skull: { icon: 0, hold: 'ez', face: -1, props: [['bench', 18, 72, 52]], kd: [-1, -1], ed: [-1, -1],
    a: { hip: [28, 65], t: 90, feet: [[12, 91], [14, 91]], hands: [[66, 54], [64, 54]] },
    b: { hip: [28, 65], t: 90, feet: [[12, 91], [14, 91]], hands: [[56, 37], [54, 37]] } },
  ez_row: { icon: 1, hold: 'ez', ed: [1, 1],
    a: { hip: [42, 52], t: 72, feet: SF, hands: [[68, 71], [66, 71]] },
    b: { hip: [42, 52], t: 72, feet: SF, hands: [[56, 56], [54, 56]] } },
  ez_rdl: { icon: 1, hold: 'ez',
    a: { hip: [48, 52], t: 0, feet: SF, hands: [[52, 52], [50, 52]] },
    b: { hip: [40, 53], t: 75, feet: SF, hands: [[67, 74], [65, 74]] } },
  ez_press: { icon: 1, hold: 'ez',
    a: { hip: [50, 52], t: 0, feet: SF, hands: [[57, 22], [56, 22]] },
    b: { hip: [50, 52], t: 0, feet: SF, hands: [[51, -4], [50, -4]] } },
  sand_carry: { icon: 0, hold: 'sand', ed: [-1, -1],
    a: { hip: [50, 52], t: 0, feet: [[60, 91], [40, 90]], hands: [[60, 36], [58, 36]] },
    b: { hip: [50, 52], t: 0, feet: [[40, 90], [60, 91]], hands: [[60, 36], [58, 36]] } },
  sand_shoulder: { icon: 0, hold: 'sandsh',
    a: { hip: [50, 52], t: 0, feet: [[60, 91], [40, 90]], hands: [[54, 14], [44, 16]] },
    b: { hip: [50, 52], t: 0, feet: [[40, 90], [60, 91]], hands: [[54, 14], [44, 16]] } },
  sand_squat: { icon: 1, hold: 'sand',
    a: { hip: [48, 51], t: 0, feet: [[55, 91], [53, 91]], hands: [[58, 34], [56, 34]] },
    b: { hip: [34, 70], t: 32, feet: [[55, 91], [53, 91]], hands: [[57, 54], [55, 54]] } },
  sand_box_squat: { icon: 1, hold: 'sand', props: [['chair', 20, 76, 20]],   // ท่า box_squat มือกอดกระสอบแนบอก
    a: { hip: [48, 51], t: 0, feet: [[55, 91], [53, 91]], hands: [[58, 34], [56, 34]] },
    b: { hip: [34, 70], t: 32, feet: [[55, 91], [53, 91]], hands: [[57, 54], [55, 54]] } },
  suitcase: { icon: 0, hold: 'db1',
    a: { hip: [50, 52], t: 0, feet: [[60, 91], [40, 90]], hands: [[52, 81], [48, 81]] },
    b: { hip: [50, 52], t: 0, feet: [[40, 90], [60, 91]], hands: [[52, 81], [48, 81]] } },
  sand_row: { icon: 1, hold: 'sand', ed: [1, 1],
    a: { hip: [42, 52], t: 72, feet: SF, hands: [[68, 71], [66, 71]] },
    b: { hip: [42, 52], t: 72, feet: SF, hands: [[56, 56], [54, 56]] } },
  sand_rlunge: { icon: 1, hold: 'sandsh',
    a: { hip: [50, 52], t: 2, feet: [[54, 91], [50, 91]], hands: [[56, 16], [46, 18]] },
    b: { hip: [44, 66], t: 6, feet: [[60, 91], [20, 90]], hands: [[52, 30], [42, 32]] } },
  sand_wlunge: { icon: 0, hold: 'sandsh',
    a: { hip: [44, 66], t: 6, feet: [[60, 91], [20, 90]], hands: [[52, 30], [42, 32]] },
    b: { hip: [56, 66], t: 6, feet: [[32, 90], [72, 91]], hands: [[64, 30], [54, 32]] } },
  sand_drag: { icon: 0, hold: 'sand',
    a: { hip: [36, 70], t: 45, feet: [[55, 91], [53, 91]], hands: [[62, 84], [60, 84]] },
    b: { hip: [48, 52], t: 0, feet: [[55, 91], [53, 91]], hands: [[58, 36], [56, 36]] } }
};
const exName = it => (exOf(it.id || it.ex_id) || {}).n || it.name || it.ex_name || '';
// ไอคอนท่าในรายการ = รูปการ์ตูนบนพื้นสีกลุ่มกล้าม (ท่าที่เพิ่มเอง = ป้ายชื่อกลุ่ม)
const GTAG = { chest: 'อก', shoulder: 'ไหล่', back: 'หลัง', arm: 'แขน', leg: 'ขา', core: 'ท้อง' };
function exThumb(x) {
  const g = (x || {}).g || '', f = x && FLAT[x.id];
  if (f) return `<div class="exfig g-${g}">${flatSvg(f, f.icon, { fit: 1 })}</div>`;
  return `<div class="extag g-${g}">${GTAG[g] || 'ท่า'}</div>`;
}
const exPics = x => { const f = x && FLAT[x.id]; return f ? `<div class="expics g-${x.g}"><div>${flatSvg(f, 0, { fit: 1 })}<span>เริ่ม</span></div><div>${flatSvg(f, 1, { fit: 1 })}<span>จบ</span></div></div>` : ''; };
const libAll = () => LIB.concat((S().my_ex || []).map(x => Object.assign({ custom: 1, u: 'r', how: '' }, x)));
const exOf = id => libAll().find(x => x.id === id);
const myEq = () => ['none'].concat(S().equip || []);
const canDo = x => myEq().indexOf(x.eq) >= 0 || (myEq().indexOf('gym') >= 0 && x.eq !== 'none');
const plan = () => (S().plan && S().plan.days && S().plan.days.length ? S().plan : null);
const unitTxt = x => (x && x.u === 's') ? 'วิ' : 'ครั้ง';

let tSeg = 'today', W = null, libG = '', libAllOn = false, libPick = -1, planOpen = '', setOpen = '', exOpen = '', eqEdit = false, tWkOpen = false, tPhaseOpen = false, tCardioOpen = false;
try { W = JSON.parse(lsGet('lp_work') || 'null'); } catch (e) {}
function saveW() { lsSet('lp_work', JSON.stringify(W)); }

// ---------- ประวัติท่า / โปรเกรส ----------
function exSessions(item) {
  const by = {};
  (D.sets || []).filter(x => (item.id && x.ex_id === item.id) || (!x.ex_id && x.ex_name === item.name))
    .forEach(x => { (by[x.session_id] = by[x.session_id] || { date: x.date, sets: [], feel: '' }).sets.push(x); if (x.feel) by[x.session_id].feel = x.feel; });
  return Object.values(by).sort((a, b) => a.date < b.date ? 1 : -1);
}
function lastTxt(item) {
  const s = exSessions(item)[0];
  if (!s) return 'ยังไม่เคยทำ';
  const ex = exOf(item.id);
  return `ครั้งก่อน ${thDate(s.date)}: ${s.sets.sort((a, b) => a.set_no - b.set_no).map(x => num(x.reps) + (num(x.kg) ? '@' + num(x.kg) : '')).join(' · ')} ${unitTxt(ex)}${s.feel ? ' · ' + FEEL[s.feel] : ''}`;
}
const FEEL = { easy: '😌 ง่าย', ok: '🙂 พอดี', hard: '😮‍💨 ยาก' };
function nextKg(kg, up) {
  const list = (S().db_kg || []).map(Number).filter(Boolean).sort((a, b) => a - b);
  if (list.length) { const c = up ? list.find(k => k > kg) : list.slice().reverse().find(k => k < kg); return c || null; }
  return up ? kg + 2 : Math.max(0, kg - 2);
}
function prog(item) {
  const ss = exSessions(item).slice(0, 2), ex = exOf(item.id) || {};
  if (!ss.length) return null;
  const top = s => s.sets.length >= item.sets && s.sets.every(x => num(x.reps) >= item.hi);
  const low = s => s.sets.some(x => num(x.reps) < item.lo) || s.feel === 'hard';
  if (ss.length === 2 && top(ss[0]) && top(ss[1]) && ss[0].feel !== 'hard') {
    if (ex.u === 's') return { dir: 'up', text: `ค้างได้ครบ 2 ครั้งติด → เพิ่มเป็น ${item.lo + 10}–${item.hi + 10} วิ`, ch: { lo: item.lo + 10, hi: item.hi + 10 } };
    if (ex.eq === 'db' && num(item.kg) > 0) { const k = nextKg(num(item.kg), true); if (k) return { dir: 'up', text: `ครบเพดานทุกเซ็ต 2 ครั้งติด → เพิ่มเป็น ${k} กก.`, ch: { kg: k } }; }
    if (ex.vol || (ex.eq === 'sand' && ex.u !== 's')) { const v = volUp(item); return v ? { dir: 'up', text: `ครบเพดาน 2 ครั้งติด → เพิ่มวอลุ่มเป็น ${v.t}`, ch: v.ch } : { dir: 'up', text: 'ครบ 5 × 20 แล้ว → ลงช้า 3 วิ ค้างล่าง 1 วิ ให้หนักขึ้น', ch: {} }; }
    if (ex.next && exOf(ex.next)) return { dir: 'up', text: `ครบเพดาน 2 ครั้งติด → ลองท่ายากขึ้น: ${exOf(ex.next).n}`, ch: { id: ex.next, name: exOf(ex.next).n } };
    return { dir: 'up', text: `ครบเพดาน 2 ครั้งติด → เพิ่มเป็น ${item.lo + 2}–${item.hi + 2} ครั้ง`, ch: { lo: item.lo + 2, hi: item.hi + 2 } };
  }
  if (low(ss[0]) && (ss[0].feel === 'hard' || (ss[1] && low(ss[1])))) {
    const prev = libAll().find(x => x.next === item.id);
    if (ex.eq === 'db' && num(item.kg) > 0) { const k = nextKg(num(item.kg), false); if (k !== null && k < num(item.kg)) return { dir: 'down', text: `${ss[0].feel === 'hard' ? 'ครั้งก่อนยาก' : 'ไม่ถึงขั้นต่ำ 2 ครั้ง'} → ลดเป็น ${k} กก. ทำท่าให้สวยก่อน`, ch: { kg: k } }; }
    if (prev) return { dir: 'down', text: `ยังหนักไป → กลับไปท่า ${prev.n} ก่อน`, ch: { id: prev.id, name: prev.n } };
    if (item.lo > 4) return { dir: 'down', text: `ยังหนักไป → ลดเป็น ${Math.max(3, item.lo - 2)}–${Math.max(5, item.hi - 2)} ${unitTxt(ex)}`, ch: { lo: Math.max(3, item.lo - 2), hi: Math.max(5, item.hi - 2) } };
  }
  return null;
}
function applyProg(di, ii) {
  const p = JSON.parse(JSON.stringify(plan())), it = p.days[di].items[ii], pr = prog(it);
  if (!pr) return;
  Object.assign(it, pr.ch); savePlan(p, true);
  toast(pr.dir === 'up' ? '⬆️ ปรับแผนแล้ว' : '⬇️ ปรับแผนแล้ว');
}

// ---------- แผน ----------
function savePlan(p, now) {
  D.settings.plan = p;
  clearTimeout(savePlan.t);
  const go2 = () => sync('saveSettings', [{ plan: D.settings.plan }]);
  if (now) { go2(); } else { savePlan.t = setTimeout(go2, 1200); }
  keepScroll();
}
function itemOf(id, g) {
  const x = exOf(id), l = (S().db_kg || []).map(Number).filter(Boolean).sort((a, b) => a - b);
  // น้ำหนักเริ่มแบบมือใหม่: ท่าเล็ก ~5 ท่าใหญ่ ~8 ถือเดิน ~16 กก. แล้วปัดเข้าขั้นที่มีจริง
  const carry = id === 'farmer' || id === 'suitcase';   // ท่าถือเดินด้วยดัมเบล
  const want = carry ? 16 : x.iso ? 5 : 8;
  const kg = x.eq === 'sand' ? num(S().sand_kg) : x.eq === 'db' ? (l.length ? l.reduce((b, k) => Math.abs(k - want) < Math.abs(b - want) ? k : b, l[0]) : want) : 0;
  if (id === 'seated_calf') return { id, name: x.n, sets: 3, lo: 10, hi: 12, kg };
  return x.u === 's' ? { id, name: x.n, sets: 3, lo: carry || x.eq === 'sand' || id === 'wall_sit' ? 30 : 20, hi: carry || x.eq === 'sand' || id === 'wall_sit' ? 45 : 40, kg } : { id, name: x.n, sets: 3, lo: x.iso ? 10 : 8, hi: x.iso ? 15 : 12, kg };
}
// แผนแนะนำจากอุปกรณ์ (ไม่ใช้ AI)
function templatePlan() {
  const n = Math.max(2, Math.min(5, (S().train_days || [1, 3, 5]).length));
  const sore = BASE().knee === 1;
  const pick = (c, used) => c.map(id => id === 'pu_knee' ? puPick() : id).find(id => { const x = exOf(id); return x && canDo(x) && used.indexOf(id) < 0 && !(sore && KNEE_HARD.indexOf(id) >= 0); });
  const SL = {
    push1: ['gym_chest', 'db_press', 'band_press', 'pu_knee'], push2: ['band_press', 'pu_knee', 'db_fly', 'pike'],
    pull1: ['gym_lat', 'neg_pull', 'db_row', 'ez_row', 'band_row', 'table_row'], pull2: ['ez_row', 'sand_row', 'db_row', 'band_row', 'table_row', 'superman'],
    squat: ['gym_legpress', 'db_goblet', 'sand_squat', 'box_squat'], squat2: ['sand_rlunge', 'box_squat', 'step_up', 'band_walk', 'side_leg'],
    hinge: ['db_rdl', 'ez_rdl', 'hip_thrust', 'glute_bridge'], shoulder: ['db_ohp', 'band_pull', 'pike'], shoulder2: ['db_lat', 'band_pull'],
    arms: ['ez_curl', 'db_curl', 'band_curl', 'hammer'], tri: ['ez_skull', 'db_tri', 'dip_chair'], calf: ['calf'], wall: ['wall_sit'], scalf: ['seated_calf', 'calf'],
    hsquat: ['sand_box_squat', 'box_squat', 'gym_legpress'], hpush: ['db_press', 'band_press', 'pu_knee'], hrdl: ['db_rdl', 'ez_rdl', 'glute_bridge'], hrow: ['db_row', 'ez_row', 'sand_row', 'band_row', 'table_row'],
    squat2b: ['sand_rlunge', 'box_squat', 'step_up'], hshoulder: ['db_ohp', 'ez_press', 'band_pull', 'pike'], hip: ['hip_thrust', 'glute_bridge'], hpull: ['neg_pull', 'hang', 'gym_lat', 'db_row', 'band_row'], carry: ['suitcase', 'sand_carry', 'farmer', 'plank'],
    core1: ['dead_bug'], core2: ['plank'], core3: ['sand_carry', 'farmer', 'bird_dog', 'side_plank'], core4: ['sand_shoulder', 'farmer', 'hang_knee', 'leg_raise']
  };
  const mk = (name, slots) => { const used = []; slots.forEach(sl => { const id = pick(SL[sl], used); if (id) used.push(id); }); return { name, items: used.map(id => levelFix(itemOf(id))) }; };
  // <= 3 วัน: A/B Hip-Biased (เพิ่ม Wall Sit ท้าย Day A และ Seated/Bent-Knee Calf Raise ใน Day B)
  const HA = ['hsquat', 'hpush', 'hrdl', 'hrow', 'calf', 'wall'], HB = ['squat2b', 'hshoulder', 'hip', 'hpull', 'carry', 'scalf'];
  const A = ['push1', 'pull1', 'squat', 'shoulder', 'core1'];
  const UA = ['push1', 'pull1', 'shoulder', 'arms', 'core1'], LA = ['squat', 'hinge', 'calf', 'core2'], UB = ['push2', 'pull2', 'shoulder2', 'tri', 'core3'], LB = ['squat2', 'hinge', 'core4'];
  let days;
  if (n <= 3) days = [mk('A · ทั้งตัว', HA), mk('B · ทั้งตัว', HB)];
  else days = [mk('บน A', UA), mk('ล่าง A', LA), mk('บน B', UB), mk('ล่าง B', LB)].concat(n === 5 ? [mk('ทั้งตัว', A)] : []);
  return { days };
}
function useTemplate() {
  if (plan() && !confirm('แทนที่แผนเดิมด้วยแผนแนะนำ?')) return;
  savePlan(templatePlan(), true); tSeg = 'plan'; keepScroll(); toast('📋 จัดแผนแนะนำแล้ว แก้ได้');
}
function aiMakePlan() {
  if (!D.gemini) return alert('ยังไม่ได้ใส่รหัส Gemini');
  if (plan() && !confirm('ให้ AI จัดแผนใหม่แทนแผนเดิม?')) return;
  const lib = libAll().filter(canDo).map(x => ({ id: x.id, n: x.n + (x.u === 's' ? ' (วินาที)' : ''), g: (GROUPS.find(g => g[0] === x.g) || [])[1] }));
  if (aiBusy) return;
  aiBusy = true; keepScroll();
  const done = () => { aiBusy = false; keepScroll(); };
  api('aiPlan', [lib, (S().train_days || [1, 3, 5]).length, baseNote()]).then(p => {
    aiBusy = false;
    p.days.forEach(d => d.items = d.items.map(it => levelFix(Object.assign(itemOf(it.id), { sets: it.sets, lo: it.lo, hi: it.hi }))));
    if (!p.days.length) { done(); return toast('AI จัดไม่สำเร็จ ลองใหม่'); }
    savePlan(p, true); tSeg = 'plan'; keepScroll(); toast('✨ AI จัดแผนแล้ว');
  }).catch(e => { done(); handleErr(e); });
}
let aiBusy = false;
const aiWork = () => `<div class="aiwork"><b>✨ AI กำลังจัดแผนให้…</b><small>ประมาณ 10–30 วินาที · ใช้แอปส่วนอื่นต่อได้เลย</small><i></i></div>`;
function nextDayIdx() {
  const p = plan(); if (!p) return 0;
  const last = (D.sets || []).filter(x => x.day_idx !== '' && x.day_idx != null).sort((a, b) => String(a.created_at) < String(b.created_at) ? 1 : -1)[0];
  return last ? (Number(last.day_idx) + 1) % p.days.length : 0;
}
const isTrainDay = d => !restToday(d) && (S().train_days || [1, 3, 5]).indexOf(new Date(d + 'T12:00:00').getDay()) >= 0;
let pickDay = -1, trOpen = '', trSw = false;
// ---------- แก้ท่าในแผนเอง (แตะแถวในการ์ดวันนี้) ----------
// ง่ายไป/ยากไป = ขั้นเดียวตามบันได: ดัมเบลขยับน้ำหนัก → ท่าถัดไป/ก่อนหน้า → ครั้ง ±2 (วินาที ±10)
// ท่า vol (ผู้ใช้เลือก 3 พ.ย.: Push-up ไม่ขึ้น Decline เน้นวอลุ่ม) → เพิ่มครั้งจนเพดาน 20 แล้วเพิ่มเซ็ต (สูงสุด 5)
// อิง Schoenfeld, Ogborn & Krieger 2017 (เซ็ต/สัปดาห์มาก = โตมาก) · Lopez 2021 (ครั้งเยอะเกือบหมดแรงโตได้เท่าหนัก)
function volUp(it) {
  if (it.hi < 20) { const hi = Math.min(20, it.hi + 2), lo = Math.min(it.lo + 2, hi - 4); return { t: lo + '–' + hi + ' ครั้ง', ch: { lo, hi } }; }
  if (it.sets < 5) return { t: (it.sets + 1) + ' เซ็ต', ch: { sets: it.sets + 1 } };
  return null;
}
function lvStep(it, up) {
  const x = exOf(it.id) || {}, sec = x.u === 's';
  if (x.eq === 'db' && num(it.kg) > 0) { const k = nextKg(num(it.kg), up); if (k && k !== num(it.kg)) return { t: (up ? 'เพิ่มเป็น ' : 'ลดเป็น ') + k + ' กก.', ch: { kg: k } }; }
  if (x.eq === 'ez' || (x.eq !== 'db' && x.eq !== 'sand' && num(it.kg) > 0)) { const k = Math.max(0, num(it.kg) + (up ? 2 : -2)); if (num(it.kg) > 0 && k > 0) return { t: k + ' กก.', ch: { kg: k } }; }
  // ถุงทรายน้ำหนักเดียว ปรับกิโลไม่ได้ → ท่านับครั้งไต่แบบวอลุ่มเหมือน Push-up
  if (up && (x.vol || (x.eq === 'sand' && !sec))) return volUp(it);
  const nx = up ? (x.next && exOf(x.next)) : libAll().find(y => y.next === it.id && canDo(y));
  if (nx && canDo(nx)) { const n = itemOf(nx.id); return { t: 'เปลี่ยนเป็น ' + nx.n, ch: { id: nx.id, name: nx.n, lo: n.lo, hi: n.hi, kg: n.kg } }; }
  const d = sec ? 10 : 2, lo = Math.max(sec ? 10 : 3, it.lo + (up ? d : -d)), hi = Math.max(lo + (sec ? 10 : 2), it.hi + (up ? d : -d));
  if (lo === it.lo && hi === it.hi) return null;
  return { t: lo + '–' + hi + ' ' + unitTxt(x), ch: { lo, hi } };
}
function trEditor(di, ii, it, x) {
  const up = lvStep(it, true), dn = lvStep(it, false), sec = x.u === 's', hasKg = x.eq === 'db' || x.eq === 'ez' || (x.eq !== 'sand' && num(it.kg) > 0);
  const stp = (lbl, val, f) => `<div class="stp"><span>${lbl}</span><div style="display:flex;align-items:center"><button onclick="trAdj(${di},${ii},'${f}',-1)">−</button><b>${val}</b><button onclick="trAdj(${di},${ii},'${f}',1)">＋</button></div></div>`;
  const alts = trSw ? libAll().filter(y => y.g === x.g && y.id !== it.id && canDo(y) && !(BASE().knee === 1 && KNEE_HARD.indexOf(y.id) >= 0)) : [];
  return `<div class="ted">
    <div class="lv"><button class="dn" ${dn ? `onclick="trLv(${di},${ii},false)"` : 'disabled style="opacity:.45"'}>😮‍💨 ยากไป<small>${dn ? esc(dn.t) : 'ง่ายสุดแล้ว'}</small></button>
      <button class="up" ${up ? `onclick="trLv(${di},${ii},true)"` : 'disabled style="opacity:.45"'}>😌 ง่ายไป<small>${up ? esc(up.t) : 'ยากสุดแล้ว'}</small></button></div>
    ${stp('เซ็ต', it.sets, 'sets')}${stp(sec ? 'วินาที' : 'ครั้ง', it.lo + '–' + it.hi, 'rep')}${hasKg ? stp('น้ำหนัก', num(it.kg) ? num(it.kg) + ' กก.' : '–', 'kg') : ''}
    ${trSw ? `<div class="sw">${alts.map(y => `<button onclick="trSwap(${di},${ii},'${y.id}')">${esc(y.n)}</button>`).join('') || '<span class="t2">ไม่มีท่าอื่นในกลุ่มนี้ที่อุปกรณ์ทำได้</span>'}</div>` : ''}
    <div class="row2"><button onclick="trSw=!trSw;keepScroll()">🔁 ${trSw ? 'ปิด' : 'เปลี่ยนท่า (กลุ่มเดียวกัน)'}</button><button style="color:#B3261E" onclick="trDel(${di},${ii})">ลบท่านี้</button></div></div>`;
}
function trEdit(di, ii, f) { const p = JSON.parse(JSON.stringify(plan())), it = p.days[di].items[ii]; f(it, p); savePlan(p); }
function trLv(di, ii, up) { const st = lvStep(plan().days[di].items[ii], up); if (!st) return; trEdit(di, ii, it => Object.assign(it, st.ch)); toast((up ? '⬆️ ' : '⬇️ ') + st.t); }
function trAdj(di, ii, f, d) {
  trEdit(di, ii, it => {
    const x = exOf(it.id) || {}, sec = x.u === 's';
    if (f === 'sets') it.sets = Math.max(1, Math.min(8, it.sets + d));
    if (f === 'rep') { const k = sec ? 5 : 1, lo = Math.max(sec ? 5 : 1, it.lo + d * k); it.hi = Math.max(lo, it.hi + d * k); it.lo = lo; }
    if (f === 'kg') { const k = x.eq === 'db' ? nextKg(num(it.kg), d > 0) : Math.max(0, num(it.kg) + d); if (k !== null) it.kg = k; }
  });
}
function trSwap(di, ii, id) { const n = itemOf(id); trEdit(di, ii, it => Object.assign(it, { id, name: n.name, lo: n.lo, hi: n.hi, kg: n.kg })); trSw = false; toast('เปลี่ยนเป็น ' + n.name); }
function trDel(di, ii) { if (!confirm('ลบ ' + exName(plan().days[di].items[ii]) + ' ออกจากแผน?')) return; trEdit(di, ii, (it, p) => p.days[di].items.splice(ii, 1)); trOpen = ''; }

// ---------- หน้า ฝึก ----------
function trainWeekBar(week, mx, L) {
  const wkMin = week.reduce((s, w) => s + w.exMin, 0);
  const wkKcal = week.reduce((s, w) => s + w.ex, 0);
  const wkDays = week.filter(w => w.exMin).length;
  return `<div class="t-strip t-wk-bar">
    <button type="button" class="t-strip-hd" onclick="tWkOpen=!tWkOpen;keepScroll()" aria-expanded="${tWkOpen}">
      <span class="t-st-ico">📊</span>
      <span class="t-st-lbl">7 วัน</span>
      <span class="t-dots" aria-hidden="true">${week.map(w => `<i class="${w.exMin ? 'on' : ''}"></i>`).join('')}</span>
      <span class="t-st-val">${wkDays}/7 วัน · ${fmt(wkMin)} น.</span>
      <span class="t-chev">${tWkOpen ? '▴' : '▾'}</span>
    </button>
    ${tWkOpen ? `<div class="t-strip-body">
      <div class="stat3c">
        <div class="sc ex"><small>⏱️ 7 วัน</small><b>${fmt(wkMin)} <small style="display:inline;font-size:12px">นาที</small></b></div>
        <div class="sc orange"><small>🔥 เผาไป</small><b>${fmt(wkKcal)}</b></div>
        <div class="sc left"><small>📅 วันที่ขยับ</small><b>${wkDays}/7</b></div>
      </div>
      <div class="actbars">${week.map(w => `<div><i class="${w.exMin ? '' : 'zero'}" style="height:${w.exMin / mx * 70}px"></i>${L[new Date(w.d + 'T12:00:00').getDay()]}</div>`).join('')}</div>
    </div>` : ''}
  </div>`;
}
function trainPhaseBar() {
  const ph = trainPhase(), z = trainZone2(), pw = planWeek(), sg = phaseSuggest();
  const open = tPhaseOpen || (typeof planStartEdit !== 'undefined' && planStartEdit);
  return `<div class="t-strip t-phase-bar">
    <div class="t-strip-hd t-phase-hd" role="button" tabindex="0" onclick="tPhaseOpen=!tPhaseOpen;keepScroll()" aria-expanded="${open}">
      <span class="t-st-ico">🏃</span>
      <span class="t-st-lbl">เฟส ${ph}/4${pw ? ` · สัปดาห์ ${pw}/50` : ''}</span>
      <span class="t-st-val">Z2 ${z.lo}–${z.hi}${sg ? ' · 🎉' : ''}</span>
      <button type="button" class="t-guide-btn" onclick="event.stopPropagation();openGuide('run')">📘 คู่มือ</button>
      <span class="t-chev">${open ? '▴' : '▾'}</span>
    </div>
    ${open ? `<div class="t-strip-body t-phase-body">${trainPhaseCard()}</div>` : ''}
  </div>`;
}
function trainHtml() {
  const td = todayIso(), week = [];
  for (let i = 6; i >= 0; i--) { const d = addDays(td, -i); week.push({ d, ...totals(dayLogs(d)) }); }
  const mx = Math.max(30, ...week.map(w => w.exMin)), L = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
  const kb = isKbMode();
  const body = kb ? kbTrainHtml() : (W ? workoutHtml() : tSeg === 'plan' ? planHtml() : tSeg === 'lib' ? libHtml() : trainToday());
  return `<div class="hd ${W ? 'tall' : 't-hero'}"><div class="hd-in"><div class="hd-top"><div class="hd-title">🏋️ ฝึก</div>${W ? '' : `<button class="hd-btn" onclick="openForm('exercise')" aria-label="เพิ่ม">＋</button>`}</div>
      ${W || kb ? '' : `<div class="seg-dk t-seg">${[['today', 'วันนี้'], ['plan', 'แผน · อุปกรณ์'], ['lib', 'ท่าทั้งหมด']].map(([k, n]) => `<button class="${tSeg === k ? 'on' : ''}" onclick="tSeg='${k}';libPick=-1;render()">${n}</button>`).join('')}</div>`}</div></div>
    <div class="wrap ${W ? '' : 't-body'}">
      ${!W && (kb || tSeg === 'today') ? trainWeekBar(week, mx, L) : ''}
      ${body}
    </div>`;
}
function eqSetupHtml(first) {
  const eq = S().equip || [], days = S().train_days || [1, 3, 5];
  return `<div class="${first ? 'tcard' : 't-eq-edit'}">${first ? '<div class="tch">🏠 เริ่มจากบอกว่ามีอุปกรณ์อะไร</div>' : ''}
    <div class="flbl" style="margin-top:4px">อุปกรณ์ที่มี (เลือกได้หลายอย่าง)</div>
    <div class="sugg">${EQ.slice(1).map(([k, n, ic]) => `<button class="chip ${eq.indexOf(k) >= 0 ? 'on' : ''}" onclick="toggleEq('${k}')">${ic} ${n}</button>`).join('')}</div>
    ${eq.indexOf('db') >= 0 ? dbSetupHtml() : ''}
    ${eq.indexOf('sand') >= 0 ? `<div class="flbl">แซนด์แบ็ก</div><div class="setrows" style="margin-top:0"><label class="setrow"><span>หนัก (ไม่รู้ เว้นไว้)</span><input inputmode="decimal" placeholder="?" value="${num(S().sand_kg) || ''}" onchange="setSandKg(this.value)"><i>กก.</i></label></div>
      <p class="note" style="margin:6px 0 0">ชั่งเอง: ยืนบนเครื่องชั่งถือถุง แล้วลบน้ำหนักตัว</p>` : ''}
    <div class="flbl">วันที่สะดวกฝึก (${days.length} วัน/สัปดาห์)</div>
    <div class="daypick">${['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map((n, i) => `<button class="${days.indexOf(i) >= 0 ? 'on' : ''}" onclick="toggleDay(${i})">${n}</button>`).join('')}</div>
    <p class="note" style="margin:8px 0 0">ตัวเปล่าทำได้เสมอ · ม้านั่งใช้เก้าอี้แข็งแรงแทนได้</p>
    ${first ? `<button class="btn pri full" style="margin-top:12px" onclick="eqDone()">ถัดไป ›</button>` : ''}</div>`;
}
function eqSectionHtml() {
  const s = S();
  return `<div class="tcard t-eq-card">
    <div class="t-eq-hd">
      <div class="tch">🏠 อุปกรณ์และวันฝึก</div>
      <button type="button" class="lnk t-eq-tog" onclick="eqEdit=!eqEdit;keepScroll()">${eqEdit ? 'ปิด' : 'แก้'}</button>
    </div>
    ${eqEdit ? eqSetupHtml(false) : `<div class="t2" style="white-space:normal;margin-top:6px;line-height:1.5">${myEq().map(k => (EQ.find(e => e[0] === k) || [])[2] + ' ' + (EQ.find(e => e[0] === k) || [])[1]).join(' · ')}${(s.db_kg || []).length ? ' (' + ((s.db_adj || {}).mode === 'adj' ? 'ดัมเบลปรับ ' + s.db_kg[0] + '–' + s.db_kg[s.db_kg.length - 1] : s.db_kg.join('/')) + ' กก.)' : ''}<br>ฝึกวัน ${(s.train_days || [1, 3, 5]).map(i => ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'][i]).join(' ')}</div>`}
  </div>`;
}
function toggleEq(k) { let e = (S().equip || []).slice(); e = e.indexOf(k) >= 0 ? e.filter(x => x !== k) : e.concat([k]); sync('saveSettings', [{ equip: e }], () => { D.settings.equip = e; }); keepScroll(); }
function setSandKg(v) { const k = Math.max(0, Number(v) || 0); sync('saveSettings', [{ sand_kg: k }], () => { D.settings.sand_kg = k; }); keepScroll(); }
function setDbKg(v) { const l = String(v).split(/[ ,/]+/).map(Number).filter(x => x > 0).sort((a, b) => a - b); sync('saveSettings', [{ db_kg: l }], () => { D.settings.db_kg = l; }); }
function toggleDay(i) { let d = (S().train_days || [1, 3, 5]).slice(); d = d.indexOf(i) >= 0 ? d.filter(x => x !== i) : d.concat([i]).sort(); if (d.length < 1) return; sync('saveSettings', [{ train_days: d }], () => { D.settings.train_days = d; }); keepScroll(); }
function eqDone() {
  const e = S().equip || [], o = { equip: e, eq_ok: true };
  if (e.indexOf('db') >= 0 && DBA().mode === 'adj' && (!(S().db_kg || []).length || (S().db_adj || {}).plate != null)) { o.db_adj = DBA(); o.db_kg = dbLadder(o.db_adj); }
  sync('saveSettings', [o], () => Object.assign(D.settings, o)); tSeg = 'today'; keepScroll();
}
// ---------- ทดสอบพื้นฐาน (เลือกระดับท่า) ----------
// base = {pu: วิดพื้นปกติ 0–4, pull: ดึงข้อ 0–3, plank: แพลงก์ 0–3, knee: 'ok'|'sore'}
const BASEQ = [
  ['pu', 'วิดพื้นปกติ (เต็มตัว) ได้กี่ครั้งติด', ['0', '1–5', '6–15', '16–25', '26+']],
  ['pull', 'ดึงข้อ (Pull-up) ได้กี่ครั้ง', ['0', '1–3', '4–8', '9+'], 'bar'],
  ['plank', 'แพลงก์ค้างได้นานแค่ไหน', ['< 20 วิ', '20–45 วิ', '45–90 วิ', '90 วิ+']],
  ['knee', 'เข่าตอนนี้', ['ปกติ', 'เจ็บบ้าง']]
];
const BASE = () => S().base || {};
function setBase(k, v) {
  const b = Object.assign({}, BASE(), { [k]: v });
  sync('saveSettings', [{ base: b }], () => { D.settings.base = b; });
  // ปรับแผนเดิมให้ตรงระดับทันที
  const p = plan();
  if (p) { const q = JSON.parse(JSON.stringify(p)), before = JSON.stringify(q); q.days.forEach(d => d.items = d.items.map(it => levelFix(it))); if (JSON.stringify(q) !== before) { savePlan(q, true); toast('ปรับท่าในแผนตามระดับแล้ว'); } }
  keepScroll();
}
function baseHtml() {
  const b = BASE(), eq = myEq();
  return `<div class="flbl" style="margin-top:4px">📏 ทดสอบพื้นฐาน — ตอบก่อนจัดแผน แผนจะได้ตรงระดับ</div><div class="setrows" style="margin-top:0">${BASEQ.filter(q => !q[3] || eq.indexOf(q[3]) >= 0 || eq.indexOf('gym') >= 0).map(([k, t, opts]) =>
    `<div class="setrow col"><span>${t}</span><div class="sugg">${opts.map((o, i) => `<button class="chip ${b[k] === i ? 'on' : ''}" onclick="setBase('${k}',${i})">${o}</button>`).join('')}</div></div>`).join('')}</div>
    <p class="note" style="margin:6px 0 0">ไม่แน่ใจ ลองทำตอนนี้เลยก็ได้ · ตอบแล้วกดจัดแผนใหม่ แผนจะปรับตาม</p>`;
}
let baseOpen = false;
const baseDone = () => { const b = BASE(); return b.pu != null && b.plank != null && b.knee != null; };
function baseCard() {
  if (!baseDone() || baseOpen) return `<div class="basecard">${baseHtml()}${baseDone() ? `<button class="btn sm" style="margin-top:8px" onclick="baseOpen=false;keepScroll()">เสร็จ</button>` : ''}</div>`;
  const b = BASE();
  return `<button class="basesum" onclick="baseOpen=true;keepScroll()">📏 ${BASEQ.filter(q => b[q[0]] != null).map(q => ({ pu: 'วิดพื้น ', pull: 'ดึงข้อ ', plank: 'แพลงก์ ', knee: 'เข่า' }[q[0]]) + q[2][b[q[0]]]).join(' · ')} <u>แก้</u></button>`;
}
// ท่าวิดพื้นตามระดับ
const puPick = () => { const v = BASE().pu; return v == null ? 'pu_knee' : ['pu_wall', 'pu_knee', 'pu', 'pu', 'pu_decline'][v]; };
// ปรับท่าให้ตรงระดับ (ใช้กับแผนแนะนำและแผนจาก AI)
function levelFix(it) {
  const b = BASE();
  if (b.pu != null && ['pu_wall', 'pu_knee', 'pu', 'pu_decline'].indexOf(it.id) >= 0) {
    const id = puPick(); if (id !== it.id) it = Object.assign(itemOf(id), { sets: it.sets });
    if (id === 'pu') Object.assign(it, b.pu >= 3 ? { lo: 10, hi: 15 } : { lo: 6, hi: 10 });
  }
  if (b.pull != null && ['neg_pull', 'pullup'].indexOf(it.id) >= 0) {
    const id = b.pull >= 2 ? 'pullup' : 'neg_pull'; if (id !== it.id) it = Object.assign(itemOf(id), { sets: it.sets });
    if (id === 'pullup') Object.assign(it, b.pull >= 3 ? { lo: 6, hi: 10 } : { lo: 3, hi: 6 });
  }
  if (b.plank != null && it.id === 'plank') Object.assign(it, [{ lo: 15, hi: 25 }, { lo: 20, hi: 40 }, { lo: 40, hi: 60 }, { lo: 60, hi: 90 }][b.plank]);
  return it;
}
function baseNote() {
  const b = BASE(), t = [];
  BASEQ.forEach(([k, q, o]) => { if (b[k] != null) t.push(q + ': ' + o[b[k]]); });
  return t.length ? 'ทดสอบพื้นฐาน — ' + t.join(' · ') + ' → เลือกระดับท่าให้เหมาะ (เช่น วิดพื้นปกติได้ 6 ครั้งขึ้นไป ห้ามใช้วิดพื้นเข่า/วิดพื้นกับผนัง)' + (b.knee === 1 ? ' · เข่าเจ็บอยู่ เลี่ยงลันจ์/ก้าวขึ้นม้านั่ง/สควอทลึก' : '') : '';
}
const KNEE_HARD = ['sand_rlunge', 'sand_wlunge', 'step_up', 'squat', 'sand_squat', 'db_goblet'];
const eqReady = () => !!(S().eq_ok || plan());

// ---------- ดัมเบล ----------
// db_adj = {mode:'adj'|'fix', min, max, step} · ปรับได้: ขั้น = เบาสุด → หนักสุด ทีละ step (ของผู้ใช้: 2–32 กก. ปรับทีละ 1 หรือ 2)
function DBA() {
  const a = S().db_adj || {};
  if (a.plate != null) return { mode: a.mode || 'adj', min: 2, max: 32, step: 1 }; // รูปแบบเก่า (ด้าม/แผ่น) ผู้ใช้ไม่รู้ค่า → ใช้สเปกจริง
  return Object.assign({ mode: 'adj', min: 2, max: 32, step: 1 }, a);
}
function dbLadder(a) {
  const st = a.step > 0 ? a.step : 1, top = a.max > a.min ? a.max : a.min + st * 15, l = [];
  for (let k = a.min; k <= top + 0.001 && l.length < 60; k += st) l.push(Math.round(k * 100) / 100);
  return l;
}
function setDba(ch) {
  const a = Object.assign(DBA(), ch);
  ['min', 'max', 'step'].forEach(k => a[k] = Math.max(0, Number(a[k]) || 0));
  if (!a.step) a.step = 1;
  const kg = a.mode === 'adj' ? dbLadder(a) : (S().db_kg || []);
  sync('saveSettings', [{ db_adj: a, db_kg: kg }], () => { D.settings.db_adj = a; D.settings.db_kg = kg; });
  keepScroll();
}
function dbSetupHtml() {
  const a = DBA(), kg = (S().db_kg || []);
  const head = `<div class="flbl">ดัมเบลแบบไหน</div><div class="seg2">${[['adj', 'ปรับน้ำหนักได้ (ใส่แผ่น)'], ['fix', 'ขนาดตายตัวหลายคู่']].map(([k, n]) => `<button class="${a.mode === k ? 'on' : ''}" onclick="setDba({mode:'${k}'})">${n}</button>`).join('')}</div>`;
  if (a.mode === 'fix') return head + `<div class="flbl">มีคู่ละกี่ กก. (คั่นด้วยจุลภาค)</div><label class="srch" style="margin:0"><input inputmode="decimal" placeholder="เช่น 4, 6, 8" value="${esc(kg.join(', '))}" onchange="setDbKg(this.value)"><span class="t2">กก.</span></label>`;
  const lad = dbLadder(a);
  return head + `<div class="setrows">
      <label class="setrow"><span>เบาสุด (ต่อข้าง)</span><input inputmode="decimal" value="${num(a.min)}" onchange="setDba({min:this.value})"><i>กก.</i></label>
      <label class="setrow"><span>หนักสุด (ต่อข้าง)</span><input inputmode="decimal" value="${num(a.max)}" onchange="setDba({max:this.value})"><i>กก.</i></label>
      <div class="setrow col"><span>ปรับเพิ่มได้ทีละ</span><div class="sugg">${[1, 2, 2.5, 5].map(p => `<button class="chip ${a.step === p ? 'on' : ''}" onclick="setDba({step:${p}})">${p} กก.</button>`).join('')}</div></div>
    </div>
    <div class="dbinfo">ขั้นที่ใช้โปรเกรส (${lad.length} ขั้น): ${lad.slice(0, 16).map(num).join(' · ')}${lad.length > 16 ? ' …' : ''} กก.</div>
    <p class="note" style="margin:6px 0 0">ดูได้จากกล่อง/หน้าสินค้า เช่น "2–32 กก. ปรับทีละ 1 หรือ 2" · ระหว่างฝึกแตะเซ็ตซ้ำแก้ กก. ที่ยกจริงได้เสมอ</p>`;
}

function kbVideos() {
  const v = S().kb_videos;
  return Array.isArray(v) && v.length ? v : [{ title: 'Kettlebell Workout 15 นาที', url: 'https://www.youtube.com/watch?v=VCcar3MA07w', min: 15 }];
}
function kbTrainHtml() {
  const vids = kbVideos();
  const w = (latestW() || { weight: 60 }).weight;
  return `<div class="tcard"><div class="tch">🎬 ออกกำลังตามคลิป Kettlebell</div>
    <p class="note" style="margin:2px 0 10px">โหมดเฉพาะโปรไฟล์ — ซ่อนตารางดัมเบล/วิดพื้น เล่นตามคลิปบนทีวีแล้วกดบันทึกได้เลย</p>
    ${vids.map((v, i) => {
      const m = num(v.min) || 15, kc = Math.round(6 * w * m / 60);
      return `<div class="card" style="padding:12px;margin-bottom:8px">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px">
          <div><div class="t1">${esc(v.title || 'คลิป Kettlebell')}</div>
          <div class="t2" style="margin:2px 0 8px">${m} นาที · ประมาณ ~${fmt(kc)} แคล</div></div>
          ${vids.length >= 2 ? `<button class="btn" style="min-width:44px;min-height:44px;padding:0;flex:none" onclick="delKbVideo(${i})" aria-label="ลบคลิป">✕</button>` : ''}
        </div>
        <div style="display:flex;gap:8px">
          <a class="btn" style="flex:1;text-align:center;text-decoration:none" href="${esc(v.url)}" target="_blank" rel="noopener">▶ เปิดคลิป</a>
          <button class="btn pri" style="flex:1.4" onclick="logKbDone(${i})">✅ ออกจบแล้ว ${m} นาที</button>
        </div></div>`;
    }).join('')}
    <button class="btn full" style="margin-top:4px" onclick="openAddKbVideo()">＋ เพิ่มลิงก์คลิป YouTube</button></div>`;
}
function logKbDone(idx) {
  const v = kbVideos()[idx] || kbVideos()[0], min = num(v.min) || 15, w = (latestW() || { weight: 60 }).weight;
  const o = { log_id: newLogId(), date: todayIso(), time: nowHM(), kind: 'exercise', name: v.title || 'Kettlebell ตามคลิป', minutes: min, kcal: Math.round(6 * w * min / 60), source: 'manual', note: 'ตามคลิป Kettlebell' };
  sync('saveLog', [o], () => D.log.push(o));
  toast(`✅ บันทึก ${o.name} (${min} นาที) แล้ว`);
}
function openAddKbVideo() {
  openSheet('เพิ่มคลิปออกกำลัง', `<div class="fld"><label>ชื่อคลิป</label><input class="inp" id="kbTitle" placeholder="เช่น Kettlebell 15 นาที"></div>
    <div class="fld"><label>ลิงก์ YouTube</label><input class="inp" id="kbUrl" placeholder="https://www.youtube.com/watch?v=..."></div>
    <div class="fld"><label>เวลา (นาที)</label><input class="inp" id="kbMin" type="text" inputmode="decimal" value="15"></div>`,
    `<button class="btn pri" onclick="saveKbVideo()">บันทึก</button>`);
}
function delKbVideo(idx) {
  const vids = kbVideos();
  if (vids.length < 2) return;
  if (!confirm('ลบคลิปนี้?')) return;
  const list = vids.filter((_, i) => i !== idx);
  D.settings.kb_videos = list;
  sync('saveSettings', [{ kb_videos: list }], () => { D.settings.kb_videos = list; });
  toast('ลบคลิปแล้ว');
  render();
}
function saveKbVideo() {
  const title = document.getElementById('kbTitle').value.trim() || 'Kettlebell ตามคลิป';
  const url = document.getElementById('kbUrl').value.trim();
  const min = Math.max(5, Math.round(num(document.getElementById('kbMin').value) || 15));
  if (!/^https?:\/\//i.test(url)) return alert('ใส่ลิงก์ https://...');
  const list = kbVideos().concat([{ title, url, min }]);
  sync('saveSettings', [{ kb_videos: list }], () => { D.settings.kb_videos = list; });
  closeSheet(); toast('เพิ่มคลิปแล้ว');
}
function trainToday() { return (curProfile() === 'p1' ? trainPhaseBar() + longRunBar() : '') + trainTodayInner(); }
function trainCardioBar() {
  const z2 = trainZone2();
  const quick = [['เดินเร็ว', '🚶'], ['ปั่นจักรยาน (กลาง)', '🚴'], ['งานไร่/งานสวน', '🌾']];
  const hardOk = curProfile() !== 'p1' || trainPhase() >= 3;   // ปั่นหนักล็อกในเฟส 1–2
  const bikeProg = [
    ['ปั่นฟื้นตัว 20 น.', 'ปั่นอยู่กับที่ (เบา)', 20, 'เบา · MET 4 · HR <' + z2.bikeLo + ' · พูดคล่อง'],
    ['ปั่น Zone 2 · 40 น.', 'ปั่นอยู่กับที่ (กลาง)', 40, 'กลาง · MET 6 · HR ' + z2.bikeLo + '–' + z2.bikeHi + ' · ทำได้ 35–55 น. · วอร์ม 5 / โซน 2 30 / คูลดาวน์ 5'],
    ['ปั่นสลับจังหวะ 25 น.', 'ปั่นอยู่กับที่ (หนัก)', 25, 'หนัก · MET 8.5 · เฉพาะวันไฟเขียว · วอร์ม 5 / หนัก 3 สลับเบา 2 × 3 รอบ / คูลดาวน์ 5']
  ];
  return `<div class="t-strip t-cardio-bar">
    <button type="button" class="t-strip-hd" onclick="tCardioOpen=!tCardioOpen;keepScroll()" aria-expanded="${tCardioOpen}">
      <span class="t-st-ico">⚡</span>
      <span class="t-st-lbl">คาร์ดิโอ · โปรแกรมปั่น</span>
      <span class="t-st-val">เดิน · ปั่น Z2</span>
      <span class="t-chev">${tCardioOpen ? '▴' : '▾'}</span>
    </button>
    ${tCardioOpen ? `<div class="t-strip-body">
      <div class="exq">${quick.map(([n, ic]) => `<button onclick="openForm('exercise');F.name='${n}';render()"><span>${ic}</span>${n}</button>`).join('')}</div>
      <div class="t-bike-lbl">🚴 โปรแกรมปั่นอยู่กับที่ (เซฟเข่า)</div>
      <div class="t-bike-list">${bikeProg.map(([lbl, nm, min, desc], i) => {
        const lock = i === 2 && !hardOk;
        return `<button class="btn full t-bike-btn${lock ? ' lock' : ''}" ${lock ? 'disabled' : `onclick="openForm('exercise');F.name='${nm}';F.minutes=${min};render()"`}><b>${lbl}${lock ? ' · 🔒 ปลดล็อกเฟส 3' : ''}</b><small class="t2">${desc}</small></button>`;
      }).join('')}</div>
    </div>` : ''}
  </div>`;
}
function trainTodayInner() {
  const s = S();
  const cardioHtml = trainCardioBar();
  if (!eqReady()) return eqSetupHtml(true) + cardioHtml;
  const p = plan();
  if (!p) return `<div class="tcard"><div class="tch">📋 ยังไม่มีแผนฝึก</div><p class="note" style="margin:4px 0 12px">เลือกวิธีจัดแผนจากอุปกรณ์ที่มี (${myEq().map(k => (EQ.find(e => e[0] === k) || [])[1]).join(', ')}) · ${(s.train_days || [1, 3, 5]).length} วัน/สัปดาห์</p>
      ${baseCard()}
      ${aiBusy ? aiWork() : ''}<div class="bigbtn2" ${aiBusy ? 'style="display:none"' : ''}><button onclick="aiMakePlan()"><span>✨</span><b>ให้ AI จัด</b><small>ดูอุปกรณ์ + เข่า + เป้าลดพุง</small></button>
        <button onclick="useTemplate()"><span>📋</span><b>แผนแนะนำ</b><small>ทั้งตัว ${(s.train_days || [1, 3, 5]).length} วัน จัดทันที</small></button></div>
      <button class="btn full" style="margin-top:8px" onclick="tSeg='plan';savePlan({days:[{name:'วัน A',items:[]}]},true)">✏️ จัดเองจากคลังท่า</button></div>` + cardioHtml;
  const di = pickDay >= 0 && pickDay < p.days.length ? pickDay : nextDayIdx(), day = p.days[di], td = todayIso();
  const doneToday = (D.sets || []).some(x => x.date === td && x.day_idx !== '');
  const train = isTrainDay(td);
  const rd = train && !doneToday ? readiness(td) : null, lite = rd && rd.lv !== 'ok';
  const exAll = logs().filter(l => l.kind === 'exercise').sort((a, b) => (a.date + a.time) < (b.date + b.time) ? 1 : -1);
  const ex = exAll.slice(0, 3);
  return `<div class="tcard today-w ${train && !doneToday ? 'go' : ''}">
      <div class="tch">${doneToday ? '✅ วันนี้ฝึกแล้ว เก่งมาก' : train ? '💪 วันนี้วันฝึก' : '😴 วันนี้วันพัก — เดิน 20–30 นาทีพอ'}</div>
      ${rd ? `<div class="rdybox ${rd.lv}"><b>${{ ok: '✓', light: '↓', rest: '☾' }[rd.lv]} ${rd.head}</b><div class="t2">${esc(rd.lv === 'ok' ? rd.why.join(' · ') : rd.cause)}</div>${rd.lv !== 'ok' ? `<div class="t2" style="margin-top:4px">${esc(rd.act)}</div>` : ''}</div>` : ''}
      <div class="hscroll" style="margin:8px -14px 10px">${p.days.map((d, i) => `<button class="chip ${i === di ? 'on' : ''}" onclick="pickDay=${i};keepScroll()">${esc(d.name)}${i === nextDayIdx() ? ' · ถัดไป' : ''}</button>`).join('')}</div>
      ${day.items.map((it, ii) => { const x = exOf(it.id) || {}, pr = prog(it);
        const op = trOpen === di + '-' + ii;
        return `<div class="trow tap ${op ? 'open' : ''}" onclick="if(!event.target.closest('.ted,.hint')){trOpen=trOpen==='${di}-${ii}'?'':'${di}-${ii}';trSw=false;keepScroll()}">${exThumb(x)}<div class="grow"><div class="t1">${esc(exName(it))}${x.k ? ' <span class="kn">เข่าปลอดภัย</span>' : ''}</div>
          <div class="t2">${lite && it.sets > 1 ? `<s style="opacity:.55">${it.sets}</s> ${it.sets - 1}` : it.sets} × ${it.lo}–${it.hi} ${unitTxt(x)}${num(it.kg) ? ' · ' + num(it.kg) + ' กก.' : ''}</div><div class="t2">${lastTxt(it)}</div>
          ${pr ? `<button class="hint ${pr.dir}" onclick="applyProg(${di},${ii})">${pr.dir === 'up' ? '⬆️' : '⬇️'} ${pr.text} · <u>ปรับแผน</u></button>` : ''}
          ${op ? trEditor(di, ii, it, x) : ''}</div></div>`; }).join('') || '<div class="empty">วันนี้ยังไม่มีท่า — ไปที่แท็บ แผน · อุปกรณ์</div>'}
      ${day.items.length ? `<p class="note" style="margin:8px 0 0">แตะท่า = ปรับ ง่ายไป/ยากไป · เซ็ต · ครั้ง · น้ำหนัก · เปลี่ยนท่า</p>` : ''}
      ${day.items.length ? (lite ? `<div style="display:flex;gap:8px"><button class="btn pri full startbtn" style="flex:1;background:${rd.lv === 'rest' ? '#4A4FB8' : '#A85E00'}" onclick="startWorkout(${di},true)">▶ ฝึกแบบเบา</button><button class="btn full" style="flex:1;height:52px;margin-top:12px;font-size:16px" onclick="startWorkout(${di})">ฝึกตามแผน</button></div>`
        : `<button class="btn pri full startbtn" onclick="startWorkout(${di})">▶ เริ่มฝึก ${esc(day.name)}</button>`) : ''}
    </div>
    ${cardioHtml}
    <div class="h-sec"><h3>🕒 ล่าสุด</h3>${exAll.length > 3 ? `<a class="lnk" onclick="go('diary')">ดูทั้งหมด ›</a>` : ''}</div>
    <div class="meal m-ex t-recent" style="margin-top:0">${ex.length ? ex.map(l => logRow(l)).join('') : '<div class="empty">ยังไม่มีการออกกำลัง</div>'}</div>`;
}

// ---------- กำลังฝึก ----------
// lite = ฝึกแบบเบา (ร่างกายยังฟื้นไม่เต็มที่): ท่าละ −1 เซ็ต น้ำหนักเท่าเดิม
function startWorkout(di, lite) {
  const day = plan().days[di];
  W = { day_idx: di, name: day.name + (lite ? ' (เบา)' : ''), start: Date.now(), date: todayIso(), items: day.items.map(it => {
    const last = exSessions(it)[0];
    return { ex_id: it.id, ex_name: exName(it), lo: it.lo, hi: it.hi, kg: num(it.kg), feel: '',
      sets: Array.from({ length: lite ? Math.max(1, it.sets - 1) : it.sets }, (_, i) => { const l = last && last.sets.find(x => Number(x.set_no) === i + 1); return { reps: it.hi, kg: num(it.kg), done: false, prev: l ? num(l.reps) : null }; }) };
  }) };
  saveW(); go('train');
}
function workoutHtml() {
  const done = W.items.reduce((s, it) => s + it.sets.filter(x => x.done).length, 0), all = W.items.reduce((s, it) => s + it.sets.length, 0);
  const min = Math.round((Date.now() - W.start) / 60000);
  return `<div class="float wfloat"><div class="wtop"><div class="grow"><div class="t1" style="font-size:17px">🏋️ ${esc(W.name)}</div><div class="t2">${min} นาที · เสร็จ ${done}/${all} เซ็ต</div></div>
      <button class="btn sm" onclick="cancelWorkout()">ยกเลิก</button></div>
      <div class="kbar" style="margin-top:2px"><i style="width:${all ? done / all * 100 : 0}%;background:linear-gradient(90deg,#A78BFA,#6B4FD0)"></i></div></div>
    ${W.items.map((it, ii) => { const x = exOf(it.ex_id) || {}, allDone = it.sets.every(s => s.done), u = unitTxt(x);
      return `<div class="wex ${allDone ? 'fin' : ''}"><div class="wexh">${exThumb(x)}<div class="grow"><div class="t1">${ii + 1}. ${esc(exName(it))}</div>
          <div class="t2">เป้า ${it.lo}–${it.hi} ${u}${it.kg ? ' · ' + it.kg + ' กก.' : ''} · ${lastTxt({ id: it.ex_id, name: it.ex_name })}</div></div>
          <button class="lnk" onclick="exOpen=exOpen==='${ii}'?'':'${ii}';keepScroll()">${exOpen === String(ii) ? 'ปิด' : 'วิธีทำ'}</button></div>
        ${exOpen === String(ii) ? `<div class="how">${exPics(x)}${esc(x.how || '-')}</div>` : ''}
        <div class="circles">${it.sets.map((s, si) => `<button class="cir ${s.done ? 'on' : ''} ${setOpen === ii + '-' + si ? 'sel' : ''}" onclick="tapSet(${ii},${si})"><b>${s.reps}</b><small>${s.done ? (s.kg ? s.kg + 'กก.' : u) : 'เซ็ต ' + (si + 1)}</small></button>`).join('')}
          <button class="cir add" onclick="addSet(${ii})">＋</button></div>
        ${setOpen.split('-')[0] === String(ii) ? setEditor(ii, Number(setOpen.split('-')[1])) : ''}
        ${allDone ? `<div class="feel">${Object.keys(FEEL).map(k => `<button class="${it.feel === k ? 'on' : ''}" onclick="W.items[${ii}].feel='${k}';saveW();keepScroll()">${FEEL[k]}</button>`).join('')}</div>` : ''}
      </div>`; }).join('')}
    <p class="note" style="margin:10px 2px">แตะวงกลม = เซ็ตเสร็จ (เริ่มจับเวลาพัก) · แตะวงกลมที่เสร็จแล้ว = แก้จำนวนจริง/น้ำหนัก · จบท่าเลือก ง่าย/พอดี/ยาก</p>
    <button class="btn pri full" style="height:52px;font-size:17px;background:linear-gradient(135deg,#6B4FD0,#9C6ADE);border:0" onclick="finishWorkout()">✅ จบการฝึก</button>`;
}
function setEditor(ii, si) {
  const s = W.items[ii].sets[si], x = exOf(W.items[ii].ex_id) || {};
  const st = (lbl, key, step, unit) => `<div class="stp"><span>${lbl}</span><button onclick="adjSet(${ii},${si},'${key}',-${step})">−</button><b>${s[key]}</b><button onclick="adjSet(${ii},${si},'${key}',${step})">＋</button><span class="t2">${unit}</span></div>`;
  return `<div class="seted">${st('ทำได้', 'reps', 1, unitTxt(x))}${(s.kg || x.eq === 'db' || x.eq === 'gym') ? st('น้ำหนัก', 'kg', x.eq === 'gym' ? 2.5 : 1, 'กก.') : ''}
    <div style="display:flex;gap:8px;margin-top:6px">${s.done ? `<button class="btn sm" onclick="W.items[${ii}].sets[${si}].done=false;setOpen='';saveW();keepScroll()">ยังไม่เสร็จ</button>` : ''}
      ${W.items[ii].sets.length > 1 ? `<button class="btn sm red" onclick="W.items[${ii}].sets.splice(${si},1);setOpen='';saveW();keepScroll()">ลบเซ็ตนี้</button>` : ''}
      <button class="btn sm pri" style="margin-left:auto" onclick="setOpen='';keepScroll()">ตกลง</button></div></div>`;
}
function tapSet(ii, si) {
  const s = W.items[ii].sets[si];
  if (!s.done) { s.done = true; setOpen = ''; saveW(); keepScroll(); startRest(W.items[ii].kg ? 90 : (num(S().rest) || 60)); }
  else { setOpen = setOpen === ii + '-' + si ? '' : ii + '-' + si; keepScroll(); }
}
function adjSet(ii, si, k, d) { const s = W.items[ii].sets[si]; s[k] = Math.max(0, r1(num(s[k]) + d)); saveW(); keepScroll(); }
function addSet(ii) { const it = W.items[ii], l = it.sets[it.sets.length - 1] || { reps: it.hi, kg: it.kg }; it.sets.push({ reps: l.reps, kg: l.kg, done: false }); saveW(); keepScroll(); }
function cancelWorkout() { if (!confirm('ยกเลิกการฝึกนี้? (ไม่บันทึก)')) return; W = null; saveW(); stopRest(); render(); }
function finishWorkout() {
  const n = W.items.reduce((s, it) => s + it.sets.filter(x => x.done).length, 0);
  if (!n) return alert('ยังไม่ได้ทำเซ็ตไหนเลย');
  const payload = { date: W.date, day_idx: W.day_idx, name: W.name, time: nowHM(), minutes: Math.max(5, Math.round((Date.now() - W.start) / 60000)),
    items: W.items.map(it => ({ ex_id: it.ex_id, ex_name: it.ex_name, feel: it.feel, sets: it.sets.filter(x => x.done).map(x => ({ reps: x.reps, kg: x.kg })) })).filter(it => it.sets.length) };
  // โชว์ผลทันที
  const sid = 'W' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  payload.session_id = sid;
  payload.items.forEach(it => it.sets.forEach((x, i) => (D.sets = D.sets || []).push({ set_id: sid + i, date: payload.date, session_id: sid, day_idx: payload.day_idx, ex_id: it.ex_id, ex_name: it.ex_name, set_no: i + 1, reps: x.reps, kg: x.kg, feel: i === it.sets.length - 1 ? it.feel : '', created_at: nowStr() })));
  W = null; saveW(); stopRest(); pickDay = -1;
  sync('saveWorkout', [payload]);
  toast(`🎉 จบการฝึก ${n} เซ็ต ${payload.minutes} นาที`);
}
function nowStr() { return todayIso() + ' ' + nowHM() + ':00'; }

// ---------- จับเวลาพัก ----------
let restEnd = 0, restT = 0;
function startRest(sec) { restEnd = Date.now() + sec * 1000; clearInterval(restT); restT = setInterval(tickRest, 250); tickRest(); }
function stopRest() { clearInterval(restT); restEnd = 0; const b = document.getElementById('restbar'); if (b) b.style.display = 'none'; }
function tickRest() {
  const b = document.getElementById('restbar'), left = Math.ceil((restEnd - Date.now()) / 1000);
  if (left <= 0) { stopRest(); toast('⏰ หมดเวลาพัก ไปเซ็ตต่อไป'); try { navigator.vibrate && navigator.vibrate(300); } catch (e) {} return; }
  b.style.display = 'flex';
  document.getElementById('restT').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
}

// ---------- แท็บ แผน · อุปกรณ์ ----------
function planHtml() {
  const p = plan(), s = S();
  const eqBlock = eqSectionHtml();
  const head = `<div class="tcard"><div class="tch">📋 แผนฝึก ${(s.train_days || [1, 3, 5]).length} วัน/สัปดาห์</div>
      ${baseCard()}
      ${aiBusy ? aiWork() : ''}<div class="bigbtn2" style="margin-top:10px${aiBusy ? ';display:none' : ''}"><button onclick="aiMakePlan()"><span>✨</span><b>${p ? 'AI จัดใหม่' : 'ให้ AI จัด'}</b></button><button onclick="useTemplate()"><span>📋</span><b>แผนแนะนำ</b></button></div>
      <div class="flbl">พักระหว่างเซ็ต (ท่าตัวเปล่า · ท่าถือน้ำหนักพัก 90 วิ)</div>
      <div class="chips">${[45, 60, 90].map(v => `<button class="chip ${(num(s.rest) || 60) === v ? 'on' : ''}" onclick="sync('saveSettings',[{rest:${v}}],()=>{D.settings.rest=${v}});">${v} วิ</button>`).join('')}</div></div>`;
  if (!p) return eqBlock + head + `<div class="empty">ยังไม่มีแผน — เลือก AI จัด หรือ แผนแนะนำ ด้านบน<br><button class="btn" style="margin-top:10px" onclick="savePlan({days:[{name:'วัน A',items:[]}]},true)">✏️ เริ่มจัดเอง</button></div>`;
  return eqBlock + head + p.days.map((d, di) => `<div class="pday"><div class="pdh"><input value="${esc(d.name)}" onchange="renameDay(${di},this.value)"><button class="xbtn2" onclick="delDay(${di})" aria-label="ลบวัน">🗑️</button></div>
      ${d.items.map((it, ii) => { const x = exOf(it.id) || {}, key = di + '-' + ii, on = planOpen === key;
        return `<button class="row" onclick="planOpen=planOpen==='${key}'?'':'${key}';keepScroll()">${exThumb(x)}
            <div class="grow"><div class="t1">${esc(exName(it))}</div><div class="t2">${it.sets} × ${it.lo}–${it.hi} ${unitTxt(x)}${num(it.kg) ? ' · ' + num(it.kg) + ' กก.' : ''}</div></div><span class="t2">${on ? '▴' : '▾'}</span></button>
          ${on ? `<div class="seted" style="margin:0 12px 10px">${['sets', 'lo', 'hi'].map(k => `<div class="stp"><span>${{ sets: 'เซ็ต', lo: 'ขั้นต่ำ', hi: 'เพดาน' }[k]}</span><button onclick="adjPlan(${di},${ii},'${k}',-${k === 'sets' ? 1 : x.u === 's' ? 5 : 1})">−</button><b>${it[k]}</b><button onclick="adjPlan(${di},${ii},'${k}',${k === 'sets' ? 1 : x.u === 's' ? 5 : 1})">＋</button><span class="t2">${k === 'sets' ? '' : unitTxt(x)}</span></div>`).join('')}
            ${x.eq === 'db' || x.eq === 'gym' || num(it.kg) ? `<div class="stp"><span>น้ำหนัก</span><button onclick="adjPlan(${di},${ii},'kg',-${x.eq === 'gym' ? 2.5 : 1})">−</button><b>${num(it.kg)}</b><button onclick="adjPlan(${di},${ii},'kg',${x.eq === 'gym' ? 2.5 : 1})">＋</button><span class="t2">กก.</span></div>` : ''}
            <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button class="btn sm" onclick="moveItem(${di},${ii},-1)">↑</button><button class="btn sm" onclick="moveItem(${di},${ii},1)">↓</button>
              <button class="btn sm" onclick="libPick=${di};libG='${x.g || ''}';swapIdx=${ii};tSeg='lib';render()">เปลี่ยนท่า</button><button class="btn sm red" onclick="delItem(${di},${ii})">ลบ</button></div></div>` : ''}`; }).join('')}
      <button class="addr" style="color:#6B4FD0" onclick="libPick=${di};swapIdx=-1;tSeg='lib';render()">＋ เพิ่มท่า</button></div>`).join('')
    + `<button class="btn full" style="margin-top:12px" onclick="addDay()">＋ เพิ่มวัน</button>`;
}
let swapIdx = -1;
const clonePlan = () => JSON.parse(JSON.stringify(plan() || { days: [] }));
function adjPlan(di, ii, k, d) { const p = clonePlan(), it = p.days[di].items[ii]; it[k] = Math.max(k === 'kg' ? 0 : 1, r1(num(it[k]) + d)); if (it.lo > it.hi) { if (k === 'lo') it.hi = it.lo; else it.lo = it.hi; } savePlan(p); }
function moveItem(di, ii, d) { const p = clonePlan(), a = p.days[di].items, j = ii + d; if (j < 0 || j >= a.length) return; [a[ii], a[j]] = [a[j], a[ii]]; planOpen = di + '-' + j; savePlan(p); }
function delItem(di, ii) { const p = clonePlan(); p.days[di].items.splice(ii, 1); planOpen = ''; savePlan(p, true); }
function renameDay(di, v) { const p = clonePlan(); p.days[di].name = v.trim() || p.days[di].name; savePlan(p, true); }
function delDay(di) { if (!confirm('ลบวันนี้ออกจากแผน?')) return; const p = clonePlan(); p.days.splice(di, 1); savePlan(p, true); }
function addDay() { const p = clonePlan(); p.days.push({ name: 'วัน ' + String.fromCharCode(65 + p.days.length), items: [] }); savePlan(p, true); }

// ---------- แท็บ ท่าทั้งหมด ----------
function libHtml() {
  const list = libAll().filter(x => (libAllOn || canDo(x)) && (!libG || x.g === libG));
  const p = plan();
  return `${libPick >= 0 && p ? `<div class="alert info" style="display:flex;align-items:center;gap:8px"><span class="grow">${swapIdx >= 0 ? 'เลือกท่าใหม่แทน' : 'เลือกท่าใส่'} "${esc(p.days[libPick].name)}"</span><button class="btn sm" onclick="libPick=-1;tSeg='plan';render()">เสร็จ</button></div>` : ''}
    <div class="hscroll" style="margin-top:12px"><button class="chip ${!libG ? 'on' : ''}" onclick="libG='';keepScroll()">ทั้งหมด</button>${GROUPS.map(([k, n, ic]) => `<button class="chip ${libG === k ? 'on' : ''}" onclick="libG='${k}';keepScroll()">${ic} ${n}</button>`).join('')}</div>
    <label class="tgl2"><input type="checkbox" ${libAllOn ? 'checked' : ''} onchange="libAllOn=this.checked;keepScroll()"> โชว์ท่าที่ต้องใช้อุปกรณ์ที่ไม่มีด้วย</label>
    <div class="card">${list.map(x => { const on = exOpen === 'L' + x.id, eqn = EQ.find(e => e[0] === x.eq) || EQ[0];
      return `<button class="row" onclick="exOpen=exOpen==='L${x.id}'?'':'L${x.id}';keepScroll()">${exThumb(x)}
          <div class="grow"><div class="t1">${esc(x.n)}</div><div class="t2">${eqn[2]} ${eqn[1]}${x.u === 's' ? ' · จับเวลา' : ''}${x.k ? ' · 🦵 เข่าปลอดภัย' : ''}${canDo(x) ? '' : ' · ไม่มีอุปกรณ์'}</div></div>
          ${libPick >= 0 && p ? `<span class="plusb" onclick="event.stopPropagation();addToPlan('${x.id}')">＋</span>` : `<span class="t2">${on ? '▴' : '▾'}</span>`}</button>
        ${on ? `<div class="how">${exPics(x)}${esc(x.how || 'ท่าที่เพิ่มเอง')}${x.next && exOf(x.next) ? `<br><b>ท่าถัดไป:</b> ${esc(exOf(x.next).n)}` : ''}</div>` : ''}`; }).join('') || '<div class="empty">ไม่มีท่าในกลุ่มนี้</div>'}</div>
    <div class="sec"><h3>➕ เพิ่มท่าเอง</h3></div>
    <div class="card fcard"><label class="frow"><span>ชื่อท่า</span><input id="myn" placeholder="เช่น ยกขวดน้ำ"></label>
      <div class="frow"><span>กลุ่ม</span><select id="myg" style="flex:1;border:0;background:none;text-align:right;font-size:16px">${GROUPS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></div>
      <div class="frow"><span>นับเป็น</span><select id="myu" style="flex:1;border:0;background:none;text-align:right;font-size:16px"><option value="r">ครั้ง</option><option value="s">วินาที</option></select></div></div>
    <button class="btn full" style="margin-top:8px" onclick="addMyEx()">บันทึกท่า</button>`;
}
function addToPlan(id) {
  const p = clonePlan(), d = p.days[libPick];
  if (swapIdx >= 0) { const old = d.items[swapIdx], it = itemOf(id); d.items[swapIdx] = Object.assign(it, { sets: old.sets }); swapIdx = -1; toast('เปลี่ยนท่าแล้ว'); savePlan(p, true); libPick = -1; tSeg = 'plan'; render(); return; }
  d.items.push(itemOf(id)); savePlan(p, true); toast('เพิ่ม ' + exOf(id).n);
}
function addMyEx() {
  const n = document.getElementById('myn').value.trim(); if (!n) return alert('ใส่ชื่อท่า');
  const x = { id: 'my_' + Date.now().toString(36), n, g: document.getElementById('myg').value, eq: 'none', u: document.getElementById('myu').value, how: '' };
  const l = (S().my_ex || []).concat([x]);
  sync('saveSettings', [{ my_ex: l }], () => { D.settings.my_ex = l; });
  toast('เพิ่มท่าแล้ว');
}

// การ์ดฝึกบนหน้าวันนี้
function trainCardToday() {
  const p = plan(), td = todayIso();
  if (W) return `<button class="row trow-go" onclick="go('train')"><div class="ico">🏋️</div><div class="grow"><div class="t1">กำลังฝึก: ${esc(W.name)}</div><div class="t2">แตะเพื่อกลับไปนับเซ็ต</div></div><span>›</span></button>`;
  if (!eqReady()) return `<button class="row" onclick="tSeg='today';go('train')"><div class="ico">🏠</div><div class="grow"><div class="t1">ตั้งอุปกรณ์ + จัดแผนฝึก</div><div class="t2">ใช้เวลา 1 นาที</div></div><span>›</span></button>`;
  if (!p) return `<button class="row" onclick="tSeg='today';go('train')"><div class="ico">📋</div><div class="grow"><div class="t1">จัดแผนฝึก</div><div class="t2">ให้ AI จัด หรือใช้แผนแนะนำ</div></div><span>›</span></button>`;
  const done = (D.sets || []).some(x => x.date === td && x.day_idx !== '');
  if (done) return `<div class="row"><div class="ico">✅</div><div class="grow"><div class="t1">วันนี้ฝึกแล้ว</div></div></div>`;
  if (!isTrainDay(td)) return `<div class="row"><div class="ico">😴</div><div class="grow"><div class="t1">วันพักกล้าม</div><div class="t2">เดินเบา ๆ 20–30 นาทีพอ</div></div></div>`;
  const d = p.days[nextDayIdx()], rd = readiness(td);
  return `<button class="row trow-go" onclick="tSeg='today';go('train')"><div class="ico">💪</div><div class="grow"><div class="t1">วันนี้ฝึก ${esc(d.name)}</div>${rd && rd.lv !== 'ok' ? `<div class="t2" style="color:${rd.lv === 'light' ? 'var(--warn)' : '#353A99'}">${rd.head} · แนะนำฝึกแบบเบา</div>` : ''}<div class="t2">${d.items.length} ท่า · ${d.items.slice(0, 3).map(i => i.name).join(', ')}${d.items.length > 3 ? '…' : ''}</div></div><span class="gobtn">เริ่ม ›</span></button>`;
}
