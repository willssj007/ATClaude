package atclaude.desktop;

import atclaude.bridge.Bridge;
import atclaude.bridge.ForgeRuntime;
import atclaude.bridge.ImageService;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.awt.Desktop;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * Version ordinateur : Forge tourne dans ce processus et l'interface s'ouvre dans le navigateur,
 * sur http://127.0.0.1:PORT. Rien n'écoute en dehors de la machine.
 *
 * Options : --assets DOSSIER (contient res/), --data DOSSIER, --ui DOSSIER, --port N, --no-browser,
 * --mobile (démarre Forge comme sur Android, pour tester ce chemin sur ordinateur), --no-window
 */
public final class DesktopMain {

    private static final Map<String, String> TYPES = Map.ofEntries(
            Map.entry("html", "text/html; charset=utf-8"), Map.entry("js", "text/javascript; charset=utf-8"),
            Map.entry("css", "text/css; charset=utf-8"), Map.entry("svg", "image/svg+xml"), Map.entry("png", "image/png"),
            Map.entry("jpg", "image/jpeg"), Map.entry("webp", "image/webp"), Map.entry("json", "application/json"),
            Map.entry("webmanifest", "application/manifest+json"), Map.entry("woff2", "font/woff2"),
            Map.entry("ico", "image/x-icon"), Map.entry("mp3", "audio/mpeg"));

    /** Un onglet connecté au flux d'événements. */
    private static final class Client {
        final BlockingQueue<String> queue = new LinkedBlockingQueue<>();
    }

    private static final List<Client> CLIENTS = new CopyOnWriteArrayList<>();

    /**
     * Application Discord d'Arcane Table (Discord › Developer Portal › Applications) : son nom est celui que montre le
     * profil (« Joue à … »). Vide : pas de présence Discord, sauf -Datclaude.discordId ou ATCLAUDE_DISCORD_ID.
     */
    private static final String DISCORD_APP_ID = "1565444479274459317";

    private DesktopMain() { }

    public static void main(final String[] args) throws IOException {
        // Par défaut, forge/ et ui/ sont à côté du jar : c'est la disposition du paquet Windows.
        final File home = appHome();
        final String assets = option(args, "--assets", new File(home, "forge").getPath());
        final String data = option(args, "--data", System.getProperty("user.home") + File.separator + ".atclaude");
        final File ui = new File(option(args, "--ui", new File(home, "ui").getPath()));
        final int port = Integer.parseInt(option(args, "--port", "8765"));
        final boolean openBrowser = !List.of(args).contains("--no-browser");
        final boolean mobile = List.of(args).contains("--mobile");

        if (!new File(assets, "res").isDirectory()) {
            System.err.println("Ressources Forge introuvables : " + new File(assets, "res").getAbsolutePath());
            System.exit(1);
        }

        installThumbnailer();
        final Bridge bridge = new Bridge(json -> {
            for (final Client c : CLIENTS) {
                c.queue.offer(json);
            }
        });
        // Essais : une relance simulée (-Datclaude.testRestart=true), pour les boutons « Redémarrer maintenant ».
        if (Boolean.getBoolean("atclaude.testRestart")) {
            Bridge.setRestarter(() -> System.out.println("RELANCE DEMANDÉE"));
        }
        // Présence riche Discord : ce que fait le joueur s'affiche sur son profil (si Discord est ouvert).
        final String discordId = DiscordRpc.configuredId(DISCORD_APP_ID);
        if (!discordId.isEmpty()) {
            atclaude.bridge.Presence.setSink(new DiscordRpc(discordId));
        }

        final HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.setExecutor(Executors.newCachedThreadPool());
        // Seule l'interface servie ici peut parler au moteur : une page web quelconque ouverte dans le navigateur
        // ne doit pas pouvoir envoyer de commandes (relier un compte, synchroniser, jouer...) au serveur local.
        final com.sun.net.httpserver.Filter localOnly = new LocalOnly(port, false);
        server.createContext("/api/events", DesktopMain::events).getFilters().add(localOnly);
        server.createContext("/api/send", exchange -> send(exchange, bridge)).getFilters().add(localOnly);
        // Images : aussi par img0 à img3.localhost (voir ui/js/bridge.js), pour plus de connexions en parallèle.
        server.createContext("/cardimg", DesktopMain::cardImage).getFilters().add(new LocalOnly(port, true));
        server.createContext("/", exchange -> serveStatic(exchange, ui)).getFilters().add(localOnly);
        server.start();

        final String url = "http://127.0.0.1:" + port + "/";
        System.out.println("Arcane Table : " + url);
        if (openBrowser) {
            browse(url);
        }
        if (!java.awt.GraphicsEnvironment.isHeadless() && !List.of(args).contains("--no-window")) {
            ControlWindow.show(url, DesktopMain::browse);
        }

        final ForgeRuntime.Paths paths = new ForgeRuntime.Paths(
                new File(assets).getAbsolutePath(),
                new File(data, "data").getAbsolutePath(),
                new File(data, "cache").getAbsolutePath());
        final Thread loader = new Thread(() -> {
            try {
                ForgeRuntime.init(bridge, paths, !mobile);
                System.out.println("Forge prêt.");
            } catch (final Throwable e) {
                e.printStackTrace();
                bridge.notifyFatal("Échec du chargement de Forge : " + e);
            }
        }, "atclaude-loader");
        loader.start();
    }

    /** Flux Server-Sent Events : un message JSON par événement. */
    private static void events(final HttpExchange exchange) throws IOException {
        exchange.getResponseHeaders().add("Content-Type", "text/event-stream; charset=utf-8");
        exchange.getResponseHeaders().add("Cache-Control", "no-cache");
        exchange.sendResponseHeaders(200, 0);
        final Client client = new Client();
        CLIENTS.add(client);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(": ok\n\n".getBytes(StandardCharsets.UTF_8));
            out.flush();
            while (true) {
                String json = client.queue.poll(15, TimeUnit.SECONDS);
                // Une photo de la partie déjà suivie d'une autre dans la file ne sert plus.
                while (json != null && atclaude.bridge.Bridge.isState(json) && client.queue.stream().anyMatch(atclaude.bridge.Bridge::isState)) {
                    json = client.queue.poll();
                }
                final String frame = json == null ? ": ping\n\n" : "data: " + json.replace("\n", "\ndata: ") + "\n\n";
                out.write(frame.getBytes(StandardCharsets.UTF_8));
                out.flush();
            }
        } catch (final IOException | InterruptedException e) {
            // onglet fermé
        } finally {
            CLIENTS.remove(client);
        }
    }

    private static void send(final HttpExchange exchange, final Bridge bridge) throws IOException {
        if (!"POST".equals(exchange.getRequestMethod())) {
            reply(exchange, 405, "text/plain", new byte[0]);
            return;
        }
        final String body;
        try (InputStream in = exchange.getRequestBody()) {
            body = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
        bridge.receive(body);
        reply(exchange, 204, "text/plain", null);
    }

    /**
     * Petites images du plateau (demandées en mode économie) : réduites par ImageIO, gardées en JPEG dans le cache.
     */
    private static void installThumbnailer() {
        ImageService.thumbnailer = (source, target, width) -> {
            final java.awt.image.BufferedImage in = javax.imageio.ImageIO.read(source);
            if (in == null || in.getWidth() < width * 2) {
                return false;
            }
            final int height = Math.round(in.getHeight() * (float) width / in.getWidth());
            final java.awt.image.BufferedImage out = new java.awt.image.BufferedImage(width, height, java.awt.image.BufferedImage.TYPE_INT_RGB);
            final java.awt.Graphics2D g = out.createGraphics();
            g.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION, java.awt.RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.setRenderingHint(java.awt.RenderingHints.KEY_RENDERING, java.awt.RenderingHints.VALUE_RENDER_QUALITY);
            g.drawImage(in, 0, 0, width, height, null);
            g.dispose();
            final javax.imageio.ImageWriter writer = javax.imageio.ImageIO.getImageWritersByFormatName("jpg").next();
            final javax.imageio.ImageWriteParam param = writer.getDefaultWriteParam();
            param.setCompressionMode(javax.imageio.ImageWriteParam.MODE_EXPLICIT);
            param.setCompressionQuality(0.85f);
            try (javax.imageio.stream.ImageOutputStream stream = javax.imageio.ImageIO.createImageOutputStream(target)) {
                writer.setOutput(stream);
                writer.write(null, new javax.imageio.IIOImage(out, null, null), param);
            } finally {
                writer.dispose();
            }
            return true;
        };
    }

    private static void cardImage(final HttpExchange exchange) throws IOException {
        final String key = query(exchange.getRequestURI(), "key");
        ImageService.Served img = ImageService.image(key, query(exchange.getRequestURI(), "lang"), ImageService.IMAGE_WAIT_MS, "1".equals(query(exchange.getRequestURI(), "exact")));
        if ("s".equals(query(exchange.getRequestURI(), "size"))) {
            img = ImageService.small(key, img);
        }
        if (img == null) {
            reply(exchange, 404, "text/plain", new byte[0]);
            return;
        }
        // L'anglais servi en attendant la version française ne doit pas rester dans le cache du navigateur.
        exchange.getResponseHeaders().add("Cache-Control", img.cacheable() ? "max-age=604800" : "no-store");
        exchange.getResponseHeaders().add("Content-Language", img.lang());
        // Logo d'extension teint : l'image sert de masque CSS, chargé en mode CORS depuis l'interface (127.0.0.1),
        // les images venant d'imgN.localhost. Le filtre n'a laissé passer que l'origine de l'interface locale.
        final String origin = exchange.getRequestHeaders().getFirst("Origin");
        if (origin != null) {
            exchange.getResponseHeaders().add("Access-Control-Allow-Origin", origin);
        }
        exchange.getResponseHeaders().add("Vary", "Origin");
        reply(exchange, 200, ImageService.contentType(img.file()), Files.readAllBytes(img.file().toPath()));
    }

    /** Refuse les requêtes qui ne viennent pas de l'interface locale (autre site, adresse détournée par DNS). */
    private static final class LocalOnly extends com.sun.net.httpserver.Filter {
        private final List<String> hosts;
        private final List<String> origins;

        LocalOnly(final int port, final boolean imageHosts) {
            final List<String> list = new java.util.ArrayList<>(List.of("127.0.0.1:" + port, "localhost:" + port));
            if (imageHosts) {
                for (int i = 0; i < 4; i++) {
                    list.add("img" + i + ".localhost:" + port);
                }
            }
            hosts = List.copyOf(list);
            origins = List.of("http://127.0.0.1:" + port, "http://localhost:" + port);
        }

        @Override
        public void doFilter(final HttpExchange exchange, final Chain chain) throws IOException {
            final String host = exchange.getRequestHeaders().getFirst("Host");
            final String origin = exchange.getRequestHeaders().getFirst("Origin");
            if (host == null || !hosts.contains(host.toLowerCase()) || (origin != null && !origins.contains(origin.toLowerCase()))) {
                reply(exchange, 403, "text/plain", "Interdit".getBytes(StandardCharsets.UTF_8));
                return;
            }
            chain.doFilter(exchange);
        }

        @Override
        public String description() {
            return "Requêtes de l'interface locale seulement";
        }
    }

    private static void serveStatic(final HttpExchange exchange, final File root) throws IOException {
        String path = URLDecoder.decode(exchange.getRequestURI().getPath(), StandardCharsets.UTF_8);
        if (path.endsWith("/")) {
            path += "index.html";
        }
        final File file = new File(root, path).getCanonicalFile();
        if (!file.getPath().startsWith(root.getCanonicalPath() + File.separator) || !file.isFile()) {
            reply(exchange, 404, "text/plain", "Introuvable".getBytes(StandardCharsets.UTF_8));
            return;
        }
        final String name = file.getName();
        final String ext = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1) : "";
        exchange.getResponseHeaders().add("Cache-Control", "no-cache");
        reply(exchange, 200, TYPES.getOrDefault(ext, "application/octet-stream"), Files.readAllBytes(file.toPath()));
    }

    private static void reply(final HttpExchange exchange, final int code, final String type, final byte[] body) throws IOException {
        exchange.getResponseHeaders().add("Content-Type", type);
        if (body == null || body.length == 0) {
            exchange.sendResponseHeaders(code, -1);
        } else {
            exchange.sendResponseHeaders(code, body.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(body);
            }
        }
        exchange.close();
    }

    private static String query(final URI uri, final String key) {
        final String q = uri.getRawQuery();
        if (q == null) {
            return null;
        }
        for (final String part : q.split("&")) {
            final int eq = part.indexOf('=');
            if (eq > 0 && part.substring(0, eq).equals(key)) {
                return URLDecoder.decode(part.substring(eq + 1), StandardCharsets.UTF_8);
            }
        }
        return null;
    }

    static void browse(final String url) {
        try {
            if (Desktop.isDesktopSupported() && Desktop.getDesktop().isSupported(Desktop.Action.BROWSE)) {
                Desktop.getDesktop().browse(URI.create(url));
                return;
            }
        } catch (final Exception e) {
            // on affiche l'adresse ci-dessous
        }
        System.out.println("Ouvre " + url + " dans ton navigateur.");
    }

    /** Dossier du jar (ou dossier courant si on lance depuis les classes compilées). */
    private static File appHome() {
        try {
            final File jar = new File(DesktopMain.class.getProtectionDomain().getCodeSource().getLocation().toURI());
            if (jar.isFile()) {
                return jar.getParentFile();
            }
        } catch (final Exception e) {
            // dossier courant
        }
        return new File(".");
    }

    private static String option(final String[] args, final String name, final String fallback) {
        for (int i = 0; i < args.length - 1; i++) {
            if (args[i].equals(name)) {
                return args[i + 1];
            }
        }
        return fallback;
    }
}
