import UIKit
import WebKit
import CryptoKit

private let base = URL(string: "https://100ratings.github.io/typo/")!
private let webFiles = ["index.html","app.js","engine.js","categories.js","styles.css","dictionary.txt","version.json","manifest.webmanifest","sw.js"]
private let localHost = "local"
private func problem(_ message: String) -> NSError { NSError(domain: "Notas", code: 1, userInfo: [NSLocalizedDescriptionKey: message]) }
private func json(_ data: Data) throws -> [String: Any] { guard let value = try JSONSerialization.jsonObject(with: data) as? [String:Any] else { throw problem("JSON inválido") }; return value }
private func validVersion(_ s: String) -> Bool { s.range(of: #"^\d{1,6}\.\d{1,6}\.\d{1,6}$"#, options: .regularExpression) != nil }
private func newer(_ a: String, _ b: String) -> Bool {
    let x = a.split(separator: ".").compactMap { Int($0) }, y = b.split(separator: ".").compactMap { Int($0) }
    guard x.count == 3, y.count == 3 else { return false }
    return y.lexicographicallyPrecedes(x)
}
private func version(at root: URL) throws -> String {
    guard let value = try json(Data(contentsOf: root.appendingPathComponent("version.json")))["version"] as? String, validVersion(value) else { throw problem("Versão inválida") }
    return value
}
private func fileText(_ root: URL, _ name: String) throws -> String { try String(contentsOf: root.appendingPathComponent(name), encoding: .utf8) }

private final class ReleaseStore {
    let bundled = Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true)
    let root = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("NotasReleases", isDirectory: true)
    private(set) var active: URL
    private(set) var activeVersion: String
    private let fileManager = FileManager.default
    private let session: URLSession = {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.requestCachePolicy = .reloadIgnoringLocalCacheData
        cfg.timeoutIntervalForRequest = 10
        cfg.timeoutIntervalForResource = 24
        return URLSession(configuration: cfg)
    }()
    private let nativeUpdates = try! String(contentsOf: Bundle.main.url(forResource:"updates", withExtension:"js")!, encoding:.utf8)
    init() {
        active = bundled; activeVersion = (try? version(at: bundled)) ?? "1.0.23"
        try? fileManager.createDirectory(at: root, withIntermediateDirectories: true)
        var excluded = root; var values = URLResourceValues(); values.isExcludedFromBackup = true
        try? excluded.setResourceValues(values)
        if let v = try? fileText(root, "active.txt"), validVersion(v) {
            let candidate = root.appendingPathComponent(v, isDirectory: true)
            if (v == activeVersion || newer(v,activeVersion)), (try? validate(candidate, expected:v)) != nil { active=candidate; activeVersion=v }
        }
    }
    private func replace(_ s: inout String,_ from: String,_ to: String) throws {
        guard let r = s.range(of:from) else { throw problem("Versão web incompatível com esta IPA") }
        s.replaceSubrange(r, with:to)
    }
    private func section(_ s: inout String,_ start: String,_ end: String,_ content: String) throws {
        guard let a = s.range(of:start), let b = s.range(of:end,range:a.upperBound..<s.endIndex) else { throw problem("Versão web incompatível com esta IPA") }
        s.replaceSubrange(a.lowerBound..<b.lowerBound, with:content+"\n")
    }
    private func safeAreas(_ value: String) -> String {
        var s=value
        for side in ["top","bottom","left","right"] {
            s=s.replacingOccurrences(of:"env\\(safe-area-inset-"+side+"(?:,\\s*0px)?\\)", with:"var(--notas-safe-"+side+", 0px)",options:.regularExpression)
        }
        return s
    }
    func adaptedApp(_ original: String) throws -> String {
        var s=original
        try replace(&s, #"const HAP='<input type="checkbox" switch class="hap-sw" tabindex="-1">';"#, "const HAP='';")
        try replace(&s, "const vib=ms=>{try{navigator.vibrate&&navigator.vibrate(ms)}catch(_){}};", "const vib=ms=>window.__notasPulse(ms,ms===8||ms===20?S.hapticLevel:undefined);")
        try replace(&s, "'--appH', pushedDown ? window.innerHeight+'px' : '100lvh'", "'--appH', 'var(--notas-native-height,100lvh)'")
        try replace(&s, "function makePresetLink(source,base=location.href)", #"function makePresetLink(source,base="https://100ratings.github.io/typo/")"#)
        try replace(&s, "function presetFromLink(value,base=location.href)", #"function presetFromLink(value,base="https://100ratings.github.io/typo/")"#)
        try section(&s, "async function copyPreset(", "$('#presetCopy')", "async function copyPreset(link){try{await window.__notasRequest('copy',{link});presetFeedback('Link copiado')}catch(_){showPresetField(link);presetFeedback('Copie o link selecionado')}}")
        try section(&s, "$('#presetShare').addEventListener(", "$('#presetImport')", "$('#presetShare').addEventListener('click',async()=>{const link=makePresetLink(S);try{await window.__notasRequest('share',{link});presetFeedback('Configuração pronta para compartilhar')}catch(_){await copyPreset(link)}});")
        try replace(&s, "$('#hapTest').addEventListener('click',e=>{if(notHap(e))vib(20)});", "$('#hapTest').addEventListener('click',e=>{if(!notHap(e))vib(20)});")
        try section(&s, "async function checkUpdates(", "$('#checkUpdatesBtn')", nativeUpdates)
        try replace(&s, "if(current==='boot'&&!updateReloading)perform(true);", "if(current==='boot'&&!updateReloading)perform(true);\n  await window.__notasReady();")
        // WKWebView custom schemes normally support fetching their own resources; fallback uses the native local reader.
        try replace(&s, "return r.text();\n  });", "return r.text();\n  }).catch(async()=> (await window.__notasRequest('dictionary')).text);")
        return safeAreas(s)
    }
    func adaptedHTML(_ original: String) throws -> String {
        var s=original
        try replace(&s, #"<label role="button" class="row linkrow" id="hapTest"><input type="checkbox" switch="" class="hap-sw" tabindex="-1">"#, #"<label role="button" class="row linkrow" id="hapTest">"#)
        return s
    }
    func data(for path: String) throws -> Data {
        if path == "app.js" { return Data(try adaptedApp(fileText(active,path)).utf8) }
        if path == "styles.css" { return Data(try safeAreas(fileText(active,path)).utf8) }
        if path == "index.html" { return Data(try adaptedHTML(fileText(active,path)).utf8) }
        return try Data(contentsOf:active.appendingPathComponent(path))
    }
    func validate(_ dir: URL, expected: String) throws {
        guard try version(at:dir) == expected else { throw problem("Versão inconsistente") }
        for p in webFiles {
            let d=try Data(contentsOf:dir.appendingPathComponent(p))
            guard !d.isEmpty else { throw problem("Arquivo sem conteúdo") }
        }
        let app=try fileText(dir,"app.js"), html=try fileText(dir,"index.html")
        guard app.contains("const VERSION='"+expected+"';"),
              html.contains("app.js?v="+expected),
              html.contains("styles.css?v="+expected),
              html.contains("engine.js?v="+expected),
              html.contains("categories.js?v="+expected),
              try fileText(dir,"sw.js").contains("const VERSION='"+expected+"';"),
              try fileText(dir,"dictionary.txt").count > 1000 else { throw problem("Arquivos de versões diferentes") }
        _=try adaptedApp(app); _=try adaptedHTML(html)
        for name in ["assets/icon-180.png","assets/icon-192.png","assets/icon-512.png"] {
            guard (try Data(contentsOf:dir.appendingPathComponent(name))).starts(with:[137,80,78,71,13,10,26,10]) else { throw problem("Imagem inválida") }
        }
    }
    private func get(_ url: URL) async throws -> Data {
        var req=URLRequest(url:url,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:10)
        req.setValue("Notas-iOS/1",forHTTPHeaderField:"User-Agent")
        let (data,response)=try await session.data(for:req)
        guard let http=response as? HTTPURLResponse, (200..<300).contains(http.statusCode), !data.isEmpty, data.count<25_000_000 else { throw problem("Download inválido") }
        return data
    }
    func check() async throws -> String {
        let u=URL(string:"version.json?check=\(Int(Date().timeIntervalSince1970*1000))",relativeTo:base)!.absoluteURL
        guard let v=try json(await get(u))["version"] as? String,validVersion(v) else { throw problem("Versão inválida") }
        return v
    }
    func download(_ v:String) async throws {
        guard validVersion(v),newer(v,activeVersion) else { throw problem("Versão inválida") }
        let final=root.appendingPathComponent(v,isDirectory:true)
        if (try? validate(final,expected:v)) != nil { return }
        let api="https://api.github.com/repos/100ratings/typo/"
        let commit=try json(await get(URL(string:api+"commits/main")!))
        guard let sha=commit["sha"] as? String,sha.range(of:#"^[a-f0-9]{40}$"#,options:.regularExpression) != nil,
              let c=commit["commit"] as? [String:Any],let tree=c["tree"] as? [String:Any],let treeSHA=tree["sha"] as? String,
              treeSHA.range(of:#"^[a-f0-9]{40}$"#,options:.regularExpression) != nil else { throw problem("Release inválida") }
        let response=try json(await get(URL(string:api+"git/trees/"+treeSHA+"?recursive=1")!))
        guard response["truncated"] as? Bool != true,let entries=response["tree"] as? [[String:Any]] else { throw problem("Lista de arquivos inválida") }
        var files:[(String,String)]=[]
        for e in entries {
            guard e["type"] as? String == "blob",let p=e["path"] as? String,let h=e["sha"] as? String,
                  h.range(of:#"^[a-f0-9]{40}$"#,options:.regularExpression) != nil,
                  p.range(of:#"^[a-zA-Z0-9._/-]+$"#,options:.regularExpression) != nil,
                  !p.split(separator:"/").contains("..") else { continue }
            if webFiles.contains(p)||p.hasPrefix("assets/")||(!p.contains("/")&&["js","css","txt","json","webmanifest"].contains(URL(fileURLWithPath:p).pathExtension)) { files.append((p,h)) }
        }
        guard Set(webFiles).isSubset(of:Set(files.map{$0.0})), files.count<100 else { throw problem("Release incompleta") }
        let stage=root.appendingPathComponent("staging-"+UUID().uuidString,isDirectory:true)
        try fileManager.createDirectory(at:stage,withIntermediateDirectories:true)
        defer { try? fileManager.removeItem(at:stage) }
        try await withThrowingTaskGroup(of:Void.self) { group in
            for (path,hash) in files {
                group.addTask { [self] in
                    let url=URL(string:"https://raw.githubusercontent.com/100ratings/typo/"+sha+"/"+path)!
                    let data=try await get(url)
                    var blob=Data("blob \(data.count)\0".utf8);blob.append(data)
                    let actual=Insecure.SHA1.hash(data:blob).map{String(format:"%02x",$0)}.joined()
                    guard actual==hash else { throw problem("Falha de integridade") }
                    let dest=stage.appendingPathComponent(path)
                    try FileManager.default.createDirectory(at:dest.deletingLastPathComponent(),withIntermediateDirectories:true)
                    try data.write(to:dest,options:.atomic)
                }
            }
            try await group.waitForAll()
        }
        try validate(stage,expected:v)
        if fileManager.fileExists(atPath:final.path) { try fileManager.removeItem(at:final) }
        try fileManager.moveItem(at:stage,to:final)
    }
    func activate(_ v:String) throws {
        guard validVersion(v),newer(v,activeVersion) else { throw problem("Versão inválida") }
        let dir=root.appendingPathComponent(v,isDirectory:true)
        try validate(dir,expected:v)
        try Data(v.utf8).write(to:root.appendingPathComponent("active.txt"),options:.atomic)
        active=dir;activeVersion=v
    }
}

private final class LocalScheme: NSObject, WKURLSchemeHandler {
    let store: ReleaseStore
    init(_ store:ReleaseStore){ self.store=store }
    func webView(_ webView:WKWebView,start task:WKURLSchemeTask){
        guard let url=task.request.url,url.host==localHost,task.request.httpMethod=="GET" else {task.didFailWithError(problem("URL inválida"));return}
        let path=url.path=="/"||url.path.isEmpty ? "index.html" : String(url.path.dropFirst())
        guard path.range(of:#"^[a-zA-Z0-9._/-]+$"#,options:.regularExpression) != nil,
              !path.split(separator:"/").contains(".."),
              webFiles.contains(path)||path.hasPrefix("assets/")||(!path.contains("/")&&["js","css","json","txt","webmanifest"].contains(URL(fileURLWithPath:path).pathExtension)) else {task.didFailWithError(problem("Recurso inválido"));return}
        do {
            let data=try store.data(for:path)
            let ext=URL(fileURLWithPath:path).pathExtension
            let mime=["html":"text/html","css":"text/css","js":"application/javascript","json":"application/json","txt":"text/plain","png":"image/png","ico":"image/x-icon","webmanifest":"application/manifest+json","svg":"image/svg+xml","webp":"image/webp","jpg":"image/jpeg"][ext] ?? "application/octet-stream"
            let response=HTTPURLResponse(url:url,statusCode:200,httpVersion:"HTTP/1.1",headerFields:["Content-Type":mime+(["html","css","js","json","txt","webmanifest"].contains(ext) ? "; charset=utf-8":""),"Cache-Control":"no-store","Access-Control-Allow-Origin":"*"])!
            task.didReceive(response);task.didReceive(data);task.didFinish()
        } catch { task.didFailWithError(error) }
    }
    func webView(_ webView:WKWebView,stop task:WKURLSchemeTask){}
}

private final class NotesController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    private let store=ReleaseStore()
    private lazy var local=LocalScheme(store)
    private var web:WKWebView!
    private var cover:UIView?
    private var launched=false
    private var interacted=false
    private var checking=false,downloading=false,checkedLaunch=false
    private var feedback=UISelectionFeedbackGenerator()
    private var impact=UIImpactFeedbackGenerator(style:.light)
    private var subtle=UIImpactFeedbackGenerator(style:.soft)
    private var marked=UIImpactFeedbackGenerator(style:.medium)
    override var preferredStatusBarStyle:UIStatusBarStyle { traitCollection.userInterfaceStyle == .dark ? .lightContent : .darkContent }
    override var supportedInterfaceOrientations:UIInterfaceOrientationMask { .portrait }
    override var prefersStatusBarHidden:Bool { false }
    override func viewDidLoad(){
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let cfg=WKWebViewConfiguration()
        cfg.websiteDataStore = .default()
        cfg.setURLSchemeHandler(local,forURLScheme:"notas")
        cfg.userContentController.add(self,name:"notas")
        web=WKWebView(frame:view.bounds,configuration:cfg)
        web.autoresizingMask=[.flexibleWidth,.flexibleHeight]
        web.navigationDelegate=self;web.allowsBackForwardNavigationGestures=false
        web.isOpaque=false;web.backgroundColor = .systemBackground
        web.scrollView.backgroundColor = .systemBackground
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces=false;web.scrollView.alwaysBounceVertical=false;web.scrollView.alwaysBounceHorizontal=false
        web.scrollView.showsHorizontalScrollIndicator=false;web.scrollView.showsVerticalScrollIndicator=false
        web.scrollView.pinchGestureRecognizer?.isEnabled=false
        view.addSubview(web)
        let overlay=UIView(frame:view.bounds);overlay.backgroundColor = .systemBackground;overlay.autoresizingMask=[.flexibleWidth,.flexibleHeight];view.addSubview(overlay);cover=overlay
        feedback.prepare();impact.prepare();subtle.prepare();marked.prepare()
    }
    private func geometry()->[String:Double]{
        let i=view.safeAreaInsets
        return ["top":Double(i.top),"bottom":Double(i.bottom),"left":Double(i.left),"right":Double(i.right),"height":Double(view.bounds.height)]
    }
    private func geometryJS()->String {
        let obj=try! JSONSerialization.data(withJSONObject:geometry())
        return "window.__notasGeometry&&window.__notasGeometry("+String(decoding:obj,as:UTF8.self)+");"
    }
    override func viewDidLayoutSubviews(){
        super.viewDidLayoutSubviews()
        guard view.bounds.width>0,view.bounds.height>0 else{return}
        if !launched {
            launched=true
            let adapter=(try? String(contentsOf:Bundle.main.url(forResource:"adapter",withExtension:"js")!,encoding:.utf8)) ?? ""
            // At document start, supply the real native insets before app.js calculates its layout.
            web.configuration.userContentController.addUserScript(WKUserScript(source:adapter+"\n"+geometryJS(),injectionTime:.atDocumentStart,forMainFrameOnly:true))
            web.load(URLRequest(url:URL(string:"notas://local/")!))
        } else {web.evaluateJavaScript(geometryJS(),completionHandler:nil)}
    }
    override func viewSafeAreaInsetsDidChange(){super.viewSafeAreaInsetsDidChange();if launched {web.evaluateJavaScript(geometryJS(),completionHandler:nil)}}
    override func traitCollectionDidChange(_ previousTraitCollection:UITraitCollection?){super.traitCollectionDidChange(previousTraitCollection);setNeedsStatusBarAppearanceUpdate()}
    func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){
        webView.evaluateJavaScript(geometryJS(),completionHandler:nil)
        // A failed JavaScript load must not trap the app behind its startup cover.
        DispatchQueue.main.asyncAfter(deadline:.now()+3){ [weak self] in
            guard let self=self,self.cover != nil else{return}
            self.web.evaluateJavaScript("!!document.querySelector('.screen.on')"){ result,_ in
                if result as? Bool == true {self.reveal()}
                else {
                    self.reveal()
                    let a=UIAlertController(title:"Não foi possível abrir as notas",message:"Toque em Tentar novamente para carregar os arquivos locais.",preferredStyle:.alert)
                    a.addAction(UIAlertAction(title:"Tentar novamente",style:.default){_ in self.web.reload()})
                    self.present(a,animated:true)
                }
            }
        }
    }
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void){
        if let url=action.request.url,url.scheme=="notas",url.host==localHost { decisionHandler(.allow) }
        else {decisionHandler(.cancel)}
    }
    private func reveal(){
        guard let overlay=cover else{return}
        cover=nil;overlay.removeFromSuperview()
    }
    private func reply(_ id:Int,_ result:[String:Any]){
        guard let d=try? JSONSerialization.data(withJSONObject:result) else{return}
        web.evaluateJavaScript("window.__notasReply&&window.__notasReply(\(id),"+String(decoding:d,as:UTF8.self)+");",completionHandler:nil)
    }
    private func validLink(_ value:String)->Bool{
        guard let u=URL(string:value),u.scheme=="https",u.host=="100ratings.github.io",u.path=="/typo/"||u.path=="/typo/index.html",u.fragment?.hasPrefix("config=")==true,value.count<4096 else{return false}
        return true
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage){
        guard message.frameInfo.isMainFrame,message.frameInfo.request.url?.scheme=="notas",message.frameInfo.request.url?.host==localHost,
              let body=message.body as? [String:Any],let op=body["op"] as? String else{return}
        if op=="haptic"{
            let ms=body["ms"] as? Int ?? 8
            switch body["level"] as? String {
            case "subtle": subtle.impactOccurred();subtle.prepare()
            case "natural": feedback.selectionChanged();feedback.prepare()
            case "marked": marked.impactOccurred();marked.prepare()
            default:
                if ms>=12 {impact.impactOccurred();impact.prepare()} else {feedback.selectionChanged();feedback.prepare()}
            }
            return
        }
        if op=="ready"{reveal();return}
        if op=="interaction"{interacted=true;return}
        guard let id=body["id"] as? Int else{return}
        switch op {
        case "check":
            let automatic=body["automatic"] as? Bool == true
            if automatic && checkedLaunch {reply(id,["ok":true,"version":store.activeVersion]);return}
            if automatic {checkedLaunch=true}
            guard !checking else{reply(id,["ok":false]);return}
            checking=true
            Task { @MainActor in
                defer{self.checking=false}
                do { let v=try await self.store.check();self.reply(id,["ok":true,"version":v]) }
                catch {self.reply(id,["ok":false,"error":"Sem conexão ou versão indisponível"])}
            }
        case "download":
            guard !downloading,let v=body["version"] as? String else{reply(id,["ok":false]);return}
            downloading=true
            Task { @MainActor in
                defer{self.downloading=false}
                do{try await self.store.download(v);self.reply(id,["ok":true,"version":v])}
                catch{self.reply(id,["ok":false,"error":error.localizedDescription])}
            }
        case "activate":
            if body["automatic"] as? Bool == true && interacted {reply(id,["ok":true,"activated":false]);return}
            guard !downloading,let v=body["version"] as? String else{reply(id,["ok":false]);return}
            do{try store.activate(v);reply(id,["ok":true,"activated":true])}catch{reply(id,["ok":false,"error":error.localizedDescription])}
        case "dictionary":
            if let value=try? fileText(store.active,"dictionary.txt"){reply(id,["ok":true,"text":value])}else{reply(id,["ok":false])}
        case "copy","share":
            guard let link=body["link"] as? String,validLink(link) else{reply(id,["ok":false]);return}
            if op=="copy"{UIPasteboard.general.string=link;reply(id,["ok":true])}
            else{let share=UIActivityViewController(activityItems:[URL(string:link)!],applicationActivities:nil);present(share,animated:true){self.reply(id,["ok":true])}}
        default:reply(id,["ok":false])
        }
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView){ webView.reload() }
}

@main
final class AppDelegate:UIResponder,UIApplicationDelegate{
    var window:UIWindow?
    func application(_ application:UIApplication,didFinishLaunchingWithOptions launchOptions:[UIApplication.LaunchOptionsKey:Any]?=nil)->Bool{
        let win=UIWindow(frame:UIScreen.main.bounds);win.rootViewController=NotesController();win.makeKeyAndVisible();window=win
        return true
    }
}
