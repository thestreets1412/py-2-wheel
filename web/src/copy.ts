export type Language = "th" | "en";
export type SourceLanguage = "python" | "rust";

export const copy = {
	th: {
		navigation: "เมนูหลัก",
		language: "ภาษา",
		workspace: "พื้นที่ทำงาน",
		introTitle: "สร้าง Python wheel",
		tagline:
			"สร้างไฟล์ .whl จากตัวอย่าง typed Python หรือ Rust ที่มีให้ แล้วติดตั้งด้วย pip บน Windows",
		tryExample: "เลือกตัวอย่าง",
		typedPythonTutorial: "คู่มือ typed Python (ภาษาอังกฤษ)",
		modeLabel: "ภาษาของซอร์สโค้ด",
		unsupported: (name: string) =>
			`เครื่อง build นี้ยังไม่รองรับ ${name} ให้ใช้ runner รุ่นที่รองรับแล้วรีเฟรชหน้านี้`,
		rust: {
			source: "ซอร์สโค้ด Rust",
			openFile: "เปิดไฟล์ .rs",
			invalidFile: "เลือกไฟล์ .rs ขนาดไม่เกิน 192 KiB",
			checking: "กำลังตรวจ Rust",
			emptySource: "กรุณาใส่ซอร์สโค้ด Rust",
			librarySet: "ชุดไลบรารี",
			coreSet: "พื้นฐาน · PyO3",
			rayonSet: "ประมวลผลหลายคอร์ · Rayon",
			rayonExample: "ตัวอย่าง Rayon",
			rayonRequired:
				"ซอร์สนี้ใช้ Rayon ให้เลือกชุดประมวลผลหลายคอร์ · Rayon แล้วสร้าง wheel อีกครั้ง",
			numpySet: "อาร์เรย์ NumPy",
			numpyExample: "ตัวอย่าง NumPy",
			numpyRequired: "ซอร์สนี้ใช้ NumPy ให้เลือกชุดอาร์เรย์ NumPy แล้วสร้าง wheel อีกครั้ง",
			numpyOffline: "ติดตั้งบนเครื่องออฟไลน์",
			numpyPrepare:
				"บน Windows x64 ที่ออนไลน์ ให้เริ่มในโฟลเดอร์ใหม่ที่มีเฉพาะ wheel จาก Build นี้ แล้วรันคำสั่งแรกเพื่อเตรียม wheel และ NumPy",
			numpyInstall:
				"คัดลอกโฟลเดอร์ wheelhouse ไปเครื่องออฟไลน์ แล้วรันคำสั่งที่สอง เปลี่ยน -3.14 ในทั้งสองคำสั่งให้ตรงกับ Python บนเครื่องปลายทาง เช่น -3.10",
			csvSet: "อ่านและสรุปข้อมูล CSV",
			csvExample: "ตัวอย่าง CSV",
			csvRequired:
				"ซอร์สนี้ใช้ crate csv ให้เลือกชุดอ่านและสรุปข้อมูล CSV แล้วสร้าง wheel อีกครั้ง",
		},
		builder: "เครื่องมือสร้าง wheel",
		editor: "ตัวแก้ไขโค้ด",
		source: "ซอร์สโค้ด Python",
		example: "ตัวอย่าง",
		functionExample: "ตัวอย่างฟังก์ชัน",
		classExample: "ตัวอย่างคลาส",
		openFile: "เปิดไฟล์ .py",
		moduleName: "ชื่อโมดูลสำหรับ import",
		modelName: "ชื่อที่แสดงในประวัติ (ไม่บังคับ)",
		modelNameHint: "เว้นว่างเพื่อใช้ชื่อโมดูล",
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
			invalidVersion: "กรอกเวอร์ชันตาม PEP 440 เช่น 1.2.0 หรือ 2.0rc1",
			sandboxRequired:
				"เครื่อง Build นี้ยังไม่ได้เชื่อม runner แยกสำหรับซอร์สที่เขียนเอง ตอนนี้เลือกตัวอย่างเพื่อทดลองได้",
			guestExample: "เลือกโค้ดจากเมนูโหลดตัวอย่างเพื่อทดลอง Build บนเว็บ",
			guestUnavailable: "เครื่อง Build ยังไม่ได้เปิดพื้นที่เก็บสิทธิ์ทดลอง กรุณาเข้าสู่ระบบ",
			revisionRate: "บันทึกได้ 20 รุ่นต่อนาที กรุณารอสักครู่แล้วลองใหม่",
			revisionFull: "ประวัติครบ 512 รุ่นแล้ว ลบรุ่นที่ไม่ใช้ก่อนบันทึกเพิ่ม",
			guestLimit: "ใช้สิทธิ์ทดลองแล้ว เข้าสู่ระบบเพื่อสร้าง wheel เพิ่ม",
			invalidFile: "เลือกไฟล์ .py ขนาดไม่เกิน 192 KiB",
			unreadableFile: "อ่านไฟล์ไม่ได้",
			emptySource: "กรุณาใส่ซอร์สโค้ด Python",
			invalidModule:
				"ใช้ชื่อโมดูลภาษาอังกฤษตัวเล็ก เริ่มด้วยตัวอักษร ลงท้ายด้วยตัวอักษรหรือตัวเลข และเลี่ยงชื่อสงวน",
			requestTooLarge: "ขนาดคำขอสูงสุด 256 KiB กรุณาลดขนาดซอร์สโค้ด",
			runnerBusy: "มีงานกำลัง build อยู่ กรุณารอให้งานจบ",
			submitFailed: "ส่งงาน build ไม่สำเร็จ กรุณาลองอีกครั้ง",
			termsRequired: "กรุณาตรวจและยอมรับข้อกำหนดฉบับปัจจุบันก่อนส่ง Build",
			termsSaveFailed: "บันทึกการยอมรับไม่สำเร็จ กรุณาติ๊กยอมรับอีกครั้ง",
			sourceSaveFailed:
				"ยังบันทึกซอร์สไม่ได้ ซอร์สยังอยู่ในตัวแก้ไข กดสร้าง wheel เพื่อลองอีกครั้ง",
			runnerBusySourceSaved:
				"บันทึกซอร์สแล้ว เครื่อง build กำลังทำงาน กรุณากดสร้าง wheel อีกครั้งเมื่องานจบ",
			sourceConflict: "รหัสคำขอนี้ถูกใช้กับซอร์สฉบับอื่นแล้ว กรุณากดสร้าง wheel อีกครั้ง",
			signInRequired: "กรุณาเข้าสู่ระบบก่อนส่งซอร์สไป build",
			sessionChanged:
				"เซสชันเข้าสู่ระบบเปลี่ยนแล้ว คัดลอกร่างที่ต้องการเก็บ จากนั้นรีเฟรชเพื่อใช้บัญชีปัจจุบัน",
			dailyLimit:
				"ใช้สิทธิ์ Build ครบ 5 ครั้งแล้ววันนี้ บันทึกซอร์สแล้ว เริ่ม Build ได้อีกครั้งหลังเที่ยงคืนเวลาไทย",
			invalidSource: "ชื่อโมเดลหรือซอร์สมีอักขระที่ไม่รองรับ",
			moduleDependencyConflict:
				"ชุด NumPy ต้องใช้แพ็กเกจ numpy กรุณาตั้งชื่อโมดูลใหม่ เช่น numpy_tools",
			retryBuild: "ยังไม่พบงาน build กดสร้าง wheel เพื่อลองส่งคำขอเดิมอีกครั้ง",
		},
		position: (line: number, column: number) => `บรรทัด ${line} คอลัมน์ ${column}`,
		comprehension: "ตรวจว่ามี for เพียงชั้นเดียว หรือแยกเป็นลูปเพื่อสะสมค่า",
		loopExample: "ดูตัวอย่างการปรับลูป",
		guideHelp: "ดูคู่มือปรับโค้ด",
		install: "เปิด terminal ในโฟลเดอร์ดาวน์โหลด แล้วรันคำสั่งด้วย Python ที่ต้องการติดตั้ง",
	},
	en: {
		navigation: "Main navigation",
		language: "Language",
		workspace: "Workspace",
		introTitle: "Python wheels for",
		tagline:
			"Build a .whl from a built-in typed Python or Rust example, then install it with pip on Windows.",
		tryExample: "Choose an example",
		typedPythonTutorial: "Follow the typed Python tutorial",
		modeLabel: "Source language",
		unsupported: (name: string) =>
			`This runner does not support ${name}. Start a compatible runner and refresh this page.`,
		rust: {
			source: "Rust source",
			openFile: "Open .rs file",
			invalidFile: "Choose a .rs file no larger than 192 KiB.",
			checking: "Checking Rust",
			emptySource: "Enter some Rust source code.",
			librarySet: "Library set",
			coreSet: "Core · PyO3",
			rayonSet: "Parallel processing · Rayon",
			rayonExample: "Rayon example",
			rayonRequired:
				"This source uses Rayon. Select Parallel processing · Rayon as the library set and build again.",
			numpySet: "NumPy arrays",
			numpyExample: "NumPy example",
			numpyRequired:
				"This source uses NumPy. Select NumPy arrays as the library set and build again.",
			numpyOffline: "Install offline",
			numpyPrepare:
				"On an online Windows x64 PC, start in a new folder containing just the wheel from this build. Run the first command to collect your wheel and NumPy.",
			numpyInstall:
				"Copy the wheelhouse folder to the offline PC and run the second command. In both commands, replace -3.14 with the destination Python version, such as -3.10.",
			csvSet: "CSV processing",
			csvExample: "CSV example",
			csvRequired:
				"This source uses the csv crate. Select CSV processing as the library set and build again.",
		},
		builder: "Wheel builder",
		editor: "Source editor",
		source: "Python source",
		example: "Example",
		functionExample: "Function example",
		classExample: "Class example",
		openFile: "Open .py file",
		moduleName: "Module name for import",
		modelName: "Display name in history (optional)",
		modelNameHint: "Leave blank to use the module name.",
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
			invalidVersion: "Enter a PEP 440 version such as 1.2.0 or 2.0rc1.",
			sandboxRequired:
				"Custom source requires an isolated runner. Choose a built-in example on this host.",
			guestExample:
				"Choose a source from Load example for a hosted trial build.",
			guestUnavailable: "Trial storage is unavailable. Sign in to build.",
			revisionRate: "You can save 20 revisions per minute. Try again shortly.",
			revisionFull:
				"Your history has 512 revisions. Delete an old revision to save another.",
			guestLimit: "Your trial build has been used. Sign in to build again.",
			invalidFile: "Choose a .py file no larger than 192 KiB.",
			unreadableFile: "Could not read the file.",
			emptySource: "Enter some Python source code.",
			invalidModule:
				"Use a lowercase ASCII module name that starts with a letter and ends with a letter or digit. Avoid reserved names.",
			requestTooLarge:
				"The request exceeds 256 KiB. Reduce the source size and try again.",
			runnerBusy: "A build is already running. Wait for it to finish.",
			submitFailed: "Could not submit the build. Try again.",
			termsRequired:
				"Review and accept the current Terms of Use before submitting a build.",
			termsSaveFailed:
				"Could not record your acceptance. Select the checkbox to try again.",
			sourceSaveFailed:
				"Could not save the source. Your code is still in the editor. Select Build wheel to retry.",
			runnerBusySourceSaved:
				"Source saved. The runner is busy. Select Build wheel again when it finishes.",
			sourceConflict:
				"This request ID belongs to another revision. Select Build wheel again.",
			signInRequired: "Sign in before submitting source for a build.",
			dailyLimit:
				"You have used today’s 5 builds. Your source is saved. Try again after midnight in Bangkok.",
			invalidSource:
				"The model name or source contains an unsupported character.",
			moduleDependencyConflict:
				"This library set requires the numpy package. Choose a different module name, such as numpy_tools.",
			sessionChanged:
				"Your sign-in session changed. Copy any draft you want to keep, then reload to use the current account.",
			retryBuild:
				"No build was found. Select Build wheel to retry the same request.",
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
