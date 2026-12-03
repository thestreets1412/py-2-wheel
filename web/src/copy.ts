export type Language = "th" | "en";
export type SourceLanguage = "python" | "rust";

export const copy = {
  th: {
    navigation: "เมนูหลัก",
    language: "ภาษา",
    workspace: "พื้นที่ทำงาน",
    tagline:
      "เขียนฟังก์ชันหรือคลาส เลือกชื่อโมดูล แล้วนำ wheel ไปติดตั้งด้วย pip บน Windows",
    modeLabel: "ภาษาของซอร์สโค้ด",
    unsupported: (name: string) => `เครื่อง build นี้ยังไม่รองรับ ${name} ให้ใช้ runner รุ่นที่รองรับแล้วรีเฟรชหน้านี้`,
    rust: {
      source: "ซอร์สโค้ด Rust", openFile: "เปิดไฟล์ .rs",
      invalidFile: "เลือกไฟล์ .rs ขนาดไม่เกิน 192 KiB",
      checking: "กำลังตรวจ Rust",
      emptySource: "กรุณาใส่ซอร์สโค้ด Rust",
    },
    builder: "เครื่องมือสร้าง wheel",
    editor: "ตัวแก้ไขโค้ด",
    source: "ซอร์สโค้ด Python",
    example: "ตัวอย่าง",
    functionExample: "ตัวอย่างฟังก์ชัน",
    classExample: "ตัวอย่างคลาส",
    openFile: "เปิดไฟล์ .py",
    moduleName: "ชื่อโมดูล",
    target: "ติดตั้ง wheel ได้บน",
    loadingTarget: "กำลังตรวจเป้าหมาย…",
    build: "สร้าง wheel",
    busy: "กำลังดำเนินการ…",
    guideTitle: "คู่มือเขียนโค้ด",
    status: {
      queued: "รอคิว",
      checking: "กำลังตรวจ Python",
      building: "กำลังสร้าง wheel",
      ready: "ดาวน์โหลดได้แล้ว",
      failed: "สร้าง wheel ไม่สำเร็จ",
    },
    notices: {
      runnerUnavailable: "เชื่อมต่อเครื่อง build ไม่สำเร็จ",
      expired: "งานเดิมหมดอายุแล้ว กดสร้าง wheel เพื่อเริ่มใหม่",
      reconnecting: "ขาดการเชื่อมต่อ กำลังลองใหม่…",
      invalidFile: "เลือกไฟล์ .py ขนาดไม่เกิน 192 KiB",
      unreadableFile: "อ่านไฟล์ไม่ได้",
      emptySource: "กรุณาใส่ซอร์สโค้ด Python",
      invalidModule:
        "ใช้ชื่อโมดูลภาษาอังกฤษตัวเล็ก เริ่มด้วยตัวอักษร ลงท้ายด้วยตัวอักษรหรือตัวเลข และเลี่ยงชื่อสงวน",
      requestTooLarge: "ขนาดคำขอสูงสุด 256 KiB กรุณาลดขนาดซอร์สโค้ด",
      runnerBusy: "มีงานกำลัง build อยู่ กรุณารอให้งานจบ",
      submitFailed: "ส่งงาน build ไม่สำเร็จ กรุณาลองอีกครั้ง",
    },
    position: (line: number, column: number) => `บรรทัด ${line} คอลัมน์ ${column}`,
    comprehension: "ตรวจว่ามี for เพียงชั้นเดียว หรือแยกเป็นลูปเพื่อสะสมค่า",
    loopExample: "ดูตัวอย่างการปรับลูป",
    guideHelp: "ดูคู่มือปรับโค้ด",
    install:
      "เปิด terminal ในโฟลเดอร์ดาวน์โหลด แล้วรันคำสั่งด้วย Python ที่ต้องการติดตั้ง",
  },
  en: {
    navigation: "Main navigation",
    language: "Language",
    workspace: "Workspace",
    tagline:
      "Write a function or class, name your module, and install the wheel on Windows with pip.",
    modeLabel: "Source language",
    unsupported: (name: string) => `This runner does not support ${name}. Start a compatible runner and refresh this page.`,
    rust: {
      source: "Rust source", openFile: "Open .rs file",
      invalidFile: "Choose a .rs file no larger than 192 KiB.",
      checking: "Checking Rust",
      emptySource: "Enter some Rust source code.",
    },
    builder: "Wheel builder",
    editor: "Source editor",
    source: "Python source",
    example: "Example",
    functionExample: "Function example",
    classExample: "Class example",
    openFile: "Open .py file",
    moduleName: "Module name",
    target: "Wheel runs on",
    loadingTarget: "Detecting target…",
    build: "Build wheel",
    busy: "Working…",
    guideTitle: "Coding guide",
    status: {
      queued: "Queued",
      checking: "Checking Python",
      building: "Building wheel",
      ready: "Ready to download",
      failed: "Wheel build failed",
    },
    notices: {
      runnerUnavailable: "Could not connect to the build runner.",
      expired: "This build has expired. Select Build wheel to start again.",
      reconnecting: "Connection lost. Retrying…",
      invalidFile: "Choose a .py file no larger than 192 KiB.",
      unreadableFile: "Could not read the file.",
      emptySource: "Enter some Python source code.",
      invalidModule:
        "Use a lowercase ASCII module name that starts with a letter and ends with a letter or digit. Avoid reserved names.",
      requestTooLarge:
        "The request exceeds 256 KiB. Reduce the source size and try again.",
      runnerBusy: "A build is already running. Wait for it to finish.",
      submitFailed: "Could not submit the build. Try again.",
    },
    position: (line: number, column: number) =>
      `Line ${line}, column ${column}`,
    comprehension:
      "Use a single comprehension clause or write explicit loops to accumulate the result.",
    loopExample: "See the loop example",
    guideHelp: "See the coding guide",
    install:
      "Open a terminal in your downloads folder and run these commands with the Python you want to install into.",
  },
};

export type Copy = (typeof copy)[Language];
export type Notice = keyof Copy["notices"];
