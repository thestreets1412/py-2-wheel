export type Language = "th" | "en";

export const copy = {
  th: {
    navigation: "เมนูหลัก",
    language: "ภาษา",
    workspace: "พื้นที่ทำงาน",
    tagline:
      "แปลงฟังก์ชัน Python เป็น native wheel (.whl) ที่คอมไพล์จาก Rust แล้วติดตั้งได้ด้วย pip",
    builder: "เครื่องมือสร้าง wheel",
    editor: "ตัวแก้ไขโค้ด",
    source: "ซอร์สโค้ด Python",
    example: "ตัวอย่าง",
    restoreExample: "ใช้โค้ดตัวอย่าง",
    openFile: "เปิดไฟล์ .py",
    moduleName: "ชื่อโมดูล",
    target: "ติดตั้ง wheel ได้บน",
    loadingTarget: "กำลังตรวจเป้าหมาย…",
    build: "สร้าง wheel",
    busy: "กำลังดำเนินการ…",
    guideTitle: "คู่มือเขียนโค้ด",
    guide: [
      [
        "กำหนดชนิดให้ครบ",
        "ระบุชนิดของพารามิเตอร์และค่าคืน เช่น `str`, `int` และ `list[float]` สมาชิกใน list ต้องเป็นชนิดเดียวกัน",
      ],
      [
        "แยกส่วนคำนวณออกมา",
        "อ่านไฟล์และเตรียมข้อมูลใน Python เดิม แล้วส่งตัวเลข ข้อความ หรือรายการเข้าฟังก์ชัน",
      ],
      [
        "ใช้ลูปสะสมค่า",
        "เปลี่ยน comprehension เป็น `for` กับ `if` ตามตัวอย่างในตัวแก้ไขโค้ด",
      ],
      [
        "ตรวจกรณีขอบ",
        "ลอง list ว่าง ค่าที่เท่ากับ threshold และเลขเกินช่วง signed 64-bit ซึ่งจะเกิด `OverflowError`",
      ],
      [
        "ใช้ wheel เดียวกับ Python หลายรุ่น",
        "บน Windows x64 ใช้ไฟล์ abi3 เดียวกันกับ CPython แบบปกติ (เปิด GIL) ได้ตั้งแต่ 3.10 รวมถึง 3.13 และ 3.15 ส่วน 3.16 ยังเป็นรุ่นทดลอง",
      ],
    ],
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
    comprehension: "เปลี่ยน comprehension เป็นลูป for แล้วสะสมค่าทีละรอบ",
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
      "Turn Python functions into Rust-powered native wheels (.whl) you can install with pip.",
    builder: "Wheel builder",
    editor: "Source editor",
    source: "Python source",
    example: "Example",
    restoreExample: "Use sample code",
    openFile: "Open .py file",
    moduleName: "Module name",
    target: "Wheel runs on",
    loadingTarget: "Detecting target…",
    build: "Build wheel",
    busy: "Working…",
    guideTitle: "Coding guide",
    guide: [
      [
        "Annotate your types",
        "Annotate every parameter and return value, such as `str`, `int`, and `list[float]`. Use the same type for every item in a list.",
      ],
      [
        "Isolate the computation",
        "Read files and prepare data in your existing Python code. Pass numbers, strings, or lists into the function you want to compile.",
      ],
      [
        "Accumulate values in a loop",
        "Replace comprehensions with `for` and `if`, as shown in the source editor.",
      ],
      [
        "Test edge cases",
        "Try an empty list, a value equal to the threshold, and an integer beyond the signed 64-bit range, which raises `OverflowError`.",
      ],
      [
        "Use one wheel across Python versions",
        "On Windows x64 the same abi3 wheel works with standard (GIL-enabled) CPython from 3.10, including 3.13 and 3.15. Python 3.16 is in preview.",
      ],
    ],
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
      "Replace the comprehension with a for loop that accumulates the result.",
    loopExample: "See the loop example",
    guideHelp: "See the coding guide",
    install:
      "Open a terminal in your downloads folder and run these commands with the Python you want to install into.",
  },
};

export type Copy = (typeof copy)[Language];
export type Notice = keyof Copy["notices"];
