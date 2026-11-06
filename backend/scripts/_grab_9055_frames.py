import cv2
import os

src = r'backend/scripts/_cuojia_ep9_3dlook/9055.mp4'
out = r'backend/scripts/_cuojia_ep9_3dlook'
cap = cv2.VideoCapture(src)
print('open', cap.isOpened(), 'fps', cap.get(5), 'n', cap.get(7))
for t, name in [(0.8, '9055-f1.jpg'), (5, '9055-f2.jpg'), (10, '9055-f3.jpg')]:
    cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
    ok, frame = cap.read()
    print(name, ok, None if frame is None else frame.shape)
    if ok:
        cv2.imwrite(os.path.join(out, name), frame)
cap.release()
