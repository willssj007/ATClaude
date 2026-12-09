package atclaude.bridge;

import java.io.File;
import java.nio.file.Files;

/**
 * Calculs faits à la construction de l'appli (scripts/package-res.sh), livrés avec les ressources de Forge pour que
 * l'appareil n'ait pas à les refaire : l'analyse des préconstruits Commander (bracket, puissance, popularité des cartes).
 *
 * Usage : Bake DOSSIER_RESSOURCES (celui qui contient res/)
 */
public final class Bake {

    private Bake() { }

    public static void main(final String[] args) throws Exception {
        if (args.length < 1) {
            System.err.println("Usage : Bake DOSSIER_RESSOURCES");
            System.exit(64);
        }
        final File assets = new File(args[0]).getAbsoluteFile();
        final File work = Files.createTempDirectory("atclaude-bake").toFile();
        int code = 0;
        try {
            final long t0 = System.nanoTime();
            ForgeRuntime.init(new Bridge(json -> { }), new ForgeRuntime.Paths(assets.getPath(), new File(work, "user").getPath(),
                    new File(work, "cache").getPath()), true);
            Precons.bake(new File(assets, "res"));
            System.out.println("Analyse des préconstruits précalculée (" + (System.nanoTime() - t0) / 1_000_000 + " ms)");
        } catch (final Throwable e) {
            e.printStackTrace();
            code = 1;
        } finally {
            // Forge écrit son profil à côté des ressources sur ordinateur : il ne doit pas partir avec l'appli.
            new File(assets, "forge.profile.properties").delete();
            DataUpdates.deleteTree(work);
        }
        System.exit(code);
    }
}
