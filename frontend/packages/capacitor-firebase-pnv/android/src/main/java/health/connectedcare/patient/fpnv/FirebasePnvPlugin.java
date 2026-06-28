package health.connectedcare.patient.fpnv;

import android.app.Activity;
import androidx.annotation.NonNull;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.tasks.OnFailureListener;
import com.google.android.gms.tasks.OnSuccessListener;
import com.google.firebase.pnv.FirebasePhoneNumberVerification;
import com.google.firebase.pnv.VerifiedPhoneNumberTokenResult;

@CapacitorPlugin(name = "FirebasePnv")
public class FirebasePnvPlugin extends Plugin {

  private FirebasePhoneNumberVerification fpnv;
  private boolean testSessionEnabled = false;

  @Override
  public void load() {
    super.load();
    fpnv = FirebasePhoneNumberVerification.getInstance();
  }

  @PluginMethod
  public void enableTestSession(PluginCall call) {
    String token = call.getString("testSessionToken");
    if (token == null || token.isBlank()) {
      call.reject("testSessionToken is required");
      return;
    }
    if (testSessionEnabled) {
      call.reject("Test session already enabled on this instance");
      return;
    }
    try {
      fpnv.enableTestSession(token);
      testSessionEnabled = true;
      JSObject ret = new JSObject();
      ret.put("ok", true);
      call.resolve(ret);
    } catch (Exception e) {
      call.reject("enableTestSession failed: " + e.getMessage(), e);
    }
  }

  @PluginMethod
  public void isSupported(PluginCall call) {
    fpnv.getVerificationSupportInfo()
        .addOnSuccessListener(
            results -> {
              boolean supported = false;
              for (var r : results) {
                if (r.isSupported()) {
                  supported = true;
                  break;
                }
              }
              JSObject ret = new JSObject();
              ret.put("supported", supported);
              call.resolve(ret);
            })
        .addOnFailureListener(e -> call.reject(e.getMessage(), e));
  }

  @PluginMethod
  public void verifyPhoneNumber(PluginCall call) {
    Activity activity = getActivity();
    if (activity == null) {
      call.reject("No activity");
      return;
    }
    fpnv.getVerifiedPhoneNumber(activity)
        .addOnSuccessListener(
            new OnSuccessListener<VerifiedPhoneNumberTokenResult>() {
              @Override
              public void onSuccess(VerifiedPhoneNumberTokenResult result) {
                JSObject ret = new JSObject();
                ret.put("token", result.getToken());
                ret.put("phoneNumber", result.getPhoneNumber());
                call.resolve(ret);
              }
            })
        .addOnFailureListener(
            new OnFailureListener() {
              @Override
              public void onFailure(@NonNull Exception e) {
                call.reject(e.getMessage(), e);
              }
            });
  }
}
