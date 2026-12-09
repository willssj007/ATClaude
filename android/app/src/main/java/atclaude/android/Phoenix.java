package atclaude.android;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/**
 * Relance l'appli dans un nouveau processus : Forge ne charge ses cartes qu'au démarrage, et les nouvelles cartes déjà
 * préparées (voir DataUpdates) ne servent qu'à un vrai lancement. Cette activité vit dans son propre processus
 * (« :phoenix », voir le manifeste) : elle arrête l'ancien, rouvre l'appli, puis s'arrête à son tour.
 */
public final class Phoenix extends Activity {

    private static final String PID = "pid";

    /** Depuis l'appli : passe la main à Phoenix et arrête ce processus. */
    static void rebirth(final Activity from) {
        final Intent i = new Intent(from, Phoenix.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                .putExtra(PID, android.os.Process.myPid());
        from.startActivity(i);
        from.finish();
        Runtime.getRuntime().exit(0);
    }

    @Override
    protected void onCreate(final Bundle state) {
        super.onCreate(state);
        final int pid = getIntent().getIntExtra(PID, -1);
        if (pid > 0 && pid != android.os.Process.myPid()) {
            android.os.Process.killProcess(pid);
        }
        startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
        finish();
        Runtime.getRuntime().exit(0);
    }
}
