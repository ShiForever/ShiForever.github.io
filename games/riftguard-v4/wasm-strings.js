// UE 5.9 checks the full browser language first, then its base language ("zh").
window.ueStrings = window.ueStrings || {};
(() => {
  const zh = {
    'Starting...': '正在启动…',
    'Checking the browser': '检查浏览器',
    'Finding the graphics card': '检测显卡',
    'Picking the settings': '选择画质',
    'Downloading the game': '下载游戏',
    'Downloading...': '正在下载…',
    'Downloading the game...': '正在下载游戏…',
    'Starting the engine': '启动引擎',
    'Starting the engine...': '正在启动引擎…',
    'Loading the level': '加载关卡',
    'Loading the level...': '正在加载关卡…',
    'Ready: preparing shaders...': '正在准备着色器…',
    'Ready: click to play': '点击进入游戏',
    'Tap to start': '轻触屏幕开始游戏',
    'Ready': '准备就绪',
    'Click or press a key for sound': '点击或按任意键开启声音',
    'Turn your phone sideways to play': '请将手机横过来',
    'Seeing this in a link preview? Open the page in Safari to play.': '如果正在预览链接，请用 Safari 打开页面。',
    'Switching to the forward renderer...': '正在切换到前向渲染…',
    'Restarting...': '正在重新启动…',
    'Thanks for playing': '感谢游玩',
    'The game has ended.': '本局游戏已结束。',
    'Play again': '再玩一次',
    'Open the link': '打开链接',

    "%s can't run in this browser": '当前浏览器无法运行《%s》',
    "%s can't run on this GPU": '当前显卡无法运行《%s》',
    "%s can't run on this device": '当前设备无法运行《%s》',
    "%s can't run on this site": '当前网站无法运行《%s》',
    "%s can't run from a file on disk": '请从网页打开《%s》，不能直接打开本地文件',
    "%s needs the browser's hardware acceleration": '请在浏览器中开启硬件加速后再运行《%s》',
    "%s can't use the GPU in this browser": '《%s》无法通过当前浏览器使用显卡',
    'The browser stopped giving %s a GPU': '浏览器已停止向《%s》提供显卡访问权限',
    'Copy the link for Chrome': '复制链接，用 Chrome 打开',
    'Copied: paste it into Chrome': '已复制，请粘贴到 Chrome 地址栏',
    'Get Chrome': '下载 Chrome',
    'Get the downloadable version': '下载 Windows 完整版',
    'This game runs single-threaded on iPhone and iPad: the threaded version needs more memory than Safari gives a tab.': '受 Safari 标签页内存限制，iPhone 和 iPad 将以单线程模式运行游戏。',
    "This browser won't let the game store files here (private browsing), so saved games, settings and the game's log are kept only until this tab closes.": '当前浏览模式不允许保存本地文件。关闭标签页后，游戏存档、设置和日志将被清除。',
    'This browser has no room to keep the game, so it downloads again on the next visit.': '浏览器存储空间不足，下次访问时会重新下载游戏。',

    'The game stopped.': '游戏已停止运行',
    'The game stopped with an error.': '游戏遇到错误，已停止运行。',
    'The connection was lost.': '网络连接中断',
    'The connection to the game server was lost while the game was downloading. Reload to continue the download.': '下载时与服务器的连接中断。重新加载页面即可继续下载。',
    'The graphics device stopped (the GPU driver reset or the browser took the GPU back). Reload the page to play on.': '显卡驱动已重置，或浏览器已停止使用显卡。请重新加载页面再试。',
    'The game ran out of memory in this tab. Close other tabs or programs and reload; a computer with more memory helps.': '当前标签页内存不足。请关闭其他标签页或程序后重新加载，或换用内存更大的电脑。',
    "This iPhone or iPad could not give the game enough memory. Close the browser's other tabs, then close the browser (swipe it away in the app switcher), open it again and reload the game.": '这台 iPhone 或 iPad 可用内存不足。请关闭其他标签页，从应用切换器中划掉浏览器，再重新打开游戏。',
    'The game files on this site do not match their list, so the game was not started. Reload the page; if this repeats, the site has an incomplete or mixed upload.': '游戏文件与清单不符，无法启动。请重新加载页面。如果仍然失败，可能是网站文件不完整或版本不一致。',
    'Some game files on this site do not match their list, so parts of the game may be missing or wrong. Reload the page later; if this repeats, tell the site.': '部分文件与清单不符，游戏内容可能缺失或显示异常。请稍后重新加载，如果问题持续，请联系网站维护者。',
    'The game asked a question that cannot be answered in the browser, so it ended.': '游戏需要在浏览器中无法完成的确认操作，因此已退出。',
    'A file of the game is missing (or incomplete) on this site: %s. Upload it again.': '网站上的游戏文件 %s 缺失或不完整，需要重新上传。',
    "The game's module is incomplete on this site: %s. Upload it again.": '网站上的游戏模块 %s 不完整，需要重新上传。',
    'Also missing or incomplete: %s': '以下文件也缺失或不完整。%s',
    'its .wasm file': '对应的 .wasm 文件',
    '%s of %s bytes': '已接收 %s 字节，共 %s 字节',
    'incomplete': '文件不完整',
    'Reload': '重新加载',
    'Download the log': '下载日志',
    'Send a report': '发送报告',
    'Send an error report': '发送错误报告',
    'Show details': '查看详情',
    'Hide details': '收起详情',
    'What were you doing when the game stopped? (optional)': '游戏停止时你在做什么？（选填）',
    'Your comment is sent with the report. Do not include passwords or other personal information.': '你的说明会随报告一起发送。请勿填写密码或其他个人信息。',
    'Allow us to contact you about this report': '允许我们就这份报告联系你',
    'Off by default. Unless you tick this, the report has no way to contact you.': '默认不勾选。只有勾选后，报告才会包含你的联系方式。',
    'Your email address': '电子邮箱',
    'Enter your email address, or untick "Allow us to contact you about this report".': '请输入电子邮箱，或取消勾选“允许我们就这份报告联系你”。',
    'Send': '发送',
    "Don't send": '不发送',
    'Sending...': '正在发送…',
    'Report sent': '报告已发送',
    'The report could not be sent. Try again.': '发送失败，请重试。',
  };

  // The loader formats live byte counts and shader progress before looking them up.
  window.ueStrings.zh = new Proxy(zh, {
    get(table, key) {
      if (typeof key !== 'string' || Object.hasOwn(table, key)) return table[key];
      let match = /^Downloading ([\d.]+) of ([\d.]+) MB( \(from this browser\))?$/.exec(key);
      if (match) return (match[3] ? '正在读取缓存 ' : '正在下载 ') + match[1] + ' / ' + match[2] + ' MB';
      match = /^Preparing shaders (\d+) \/ (\d+)$/.exec(key);
      if (match) return '正在准备着色器 ' + match[1] + ' / ' + match[2];
      match = /^Loading textures \((\d+) left\)$/.exec(key);
      if (match) return '正在加载纹理，还剩 ' + match[1] + ' 项';
      match = /^Loading the level\.\.\. (\d+) (%|s)$/.exec(key);
      if (match) return '正在加载关卡… ' + match[1] + (match[2] === 's' ? ' 秒' : '%');
      return undefined;
    }
  });
})();
