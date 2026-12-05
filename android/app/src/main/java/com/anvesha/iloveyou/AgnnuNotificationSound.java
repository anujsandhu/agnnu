package com.anvesha.iloveyou;

import android.content.ContentResolver;
import android.content.Context;
import android.media.AudioAttributes;
import android.net.Uri;

final class AgnnuNotificationSound {
    private AgnnuNotificationSound() {}

    static Uri uri(Context context) {
        return Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://"
            + context.getPackageName() + "/raw/" + context.getResources().getResourceEntryName(R.raw.agnnu_chime));
    }

    static AudioAttributes attributes() {
        return new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
    }
}
