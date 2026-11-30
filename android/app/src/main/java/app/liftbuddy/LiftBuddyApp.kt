package app.liftbuddy

import android.app.Application
import app.liftbuddy.data.Repo
import app.liftbuddy.rust.LiftBuddy

class LiftBuddyApp : Application() {
    /** One Rust core for the whole app; it owns the on-device database. */
    val repo: Repo by lazy {
        Repo(LiftBuddy(filesDir.resolve("liftbuddy.db").path))
    }
}
