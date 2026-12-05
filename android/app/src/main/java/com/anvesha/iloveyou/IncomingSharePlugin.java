package com.anvesha.iloveyou;

import android.content.Intent;
import android.net.Uri;
import android.content.pm.ProviderInfo;
import android.util.Base64;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

@CapacitorPlugin(name = "IncomingShare")
public class IncomingSharePlugin extends Plugin {
    @PluginMethod
    public void take(PluginCall call) {
        Intent intent = getActivity().getIntent();
        JSObject result = new JSObject();
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) {
            call.resolve(result);
            return;
        }
        intent.setAction(null);
        try {
            String type = intent.getType();
            CharSequence caption = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            result.put("text", caption == null ? "" : caption.toString());
            if (type != null && type.startsWith("image/")) {
                Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                if (uri == null && intent.getClipData() != null && intent.getClipData().getItemCount() > 0)
                    uri = intent.getClipData().getItemAt(0).getUri();
                if (uri == null || !"content".equals(uri.getScheme()) || uri.getAuthority() == null)
                    throw new IllegalArgumentException();
                ProviderInfo provider = getContext().getPackageManager().resolveContentProvider(uri.getAuthority(), 0);
                if (uri.getAuthority().equals(getContext().getPackageName() + ".fileprovider") ||
                    (provider != null && getContext().getPackageName().equals(provider.packageName)))
                    throw new IllegalArgumentException();
                try (InputStream input = getContext().getContentResolver().openInputStream(uri);
                     ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                    byte[] buffer = new byte[8192];
                    int n;
                    while ((n = input.read(buffer)) != -1) {
                        if (output.size() + n > 12 * 1024 * 1024) {
                            call.reject("Choose a photo smaller than 12 MB.");
                            return;
                        }
                        output.write(buffer, 0, n);
                    }
                    result.put("bytes", Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP));
                    result.put("type", type);
                }
            }
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Could not read that shared item. Try sharing it again.");
        }
    }
}
